import { boxesIntersect, footprintOverlap, toBox, volume, type Box } from './geometry'
import {
  DEFAULT_VALIDATION_OPTIONS,
  type ItemType,
  type Placement,
  type SpacePreset,
  type ValidationOptions,
  type ValidationResult,
  type Violation,
} from './types'

/**
 * Independent plan validator. Every plan the packer or replanner produces must pass it.
 *
 * It is deliberately simple and separate from the packer so a bug in the packer
 * cannot hide itself. The physical checks are simplified approximations of
 * standard loading rules; they do not model braking, vibration or road physics.
 *
 * Errors (plan is invalid):
 *   bounds, overlap, allowed orientations, minimum support, total payload,
 *   crush limit, non-fragile resting on fragile.
 * Warnings (plan is allowed, packer should avoid):
 *   heavy box resting on a lighter box, centre of gravity off-centre (balance).
 */
export function validatePlan(
  placements: Placement[],
  catalog: ItemType[] | Map<string, ItemType>,
  space: SpacePreset,
  options: Partial<ValidationOptions> = {},
): ValidationResult {
  const opts = { ...DEFAULT_VALIDATION_OPTIONS, ...options }
  const eps = opts.epsilon
  const items = catalog instanceof Map ? catalog : new Map(catalog.map((i) => [i.sku, i]))
  const violations: Violation[] = []
  const err = (v: Omit<Violation, 'severity'>) => violations.push({ ...v, severity: 'error' })
  const warn = (v: Omit<Violation, 'severity'>) => violations.push({ ...v, severity: 'warning' })

  // --- Resolve every placement to a box; skip the ones we cannot resolve. ---
  type Entry = { p: Placement; item: ItemType; box: Box }
  const entries: Entry[] = []
  const seen = new Set<string>()
  for (const p of placements) {
    if (seen.has(p.id)) {
      err({ code: 'DUPLICATE_ID', ids: [p.id], message: `Placement id ${p.id} is used more than once.` })
      continue
    }
    seen.add(p.id)
    const item = items.get(p.sku)
    if (!item) {
      err({ code: 'UNKNOWN_SKU', ids: [p.id], message: `${p.id}: SKU ${p.sku} is not in the catalog.` })
      continue
    }
    if (!item.allowedOrientations.includes(p.orientation)) {
      err({
        code: 'ORIENTATION_NOT_ALLOWED',
        ids: [p.id],
        message: `${p.id}: orientation ${p.orientation} is not allowed for ${item.name} (allowed: ${item.allowedOrientations.join(', ')}).`,
      })
    }
    entries.push({ p, item, box: toBox(p, item) })
  }

  // --- Bounds ---
  for (const { p, box } of entries) {
    if (
      box.x < -eps || box.y < -eps || box.z < -eps ||
      box.x + box.dx > space.length + eps ||
      box.y + box.dy > space.width + eps ||
      box.z + box.dz > space.height + eps
    ) {
      err({ code: 'OUT_OF_BOUNDS', ids: [p.id], message: `${p.id} extends outside the ${space.name}.` })
    }
  }

  // --- Overlap (pairwise) ---
  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      if (boxesIntersect(entries[i].box, entries[j].box, eps)) {
        const a = entries[i].p.id
        const b = entries[j].p.id
        err({ code: 'OVERLAP', ids: [a, b], message: `${a} and ${b} overlap.` })
      }
    }
  }

  // --- Support graph: which boxes each box rests on, and the contact area. ---
  // A box rests on another when its bottom face touches the other's top face (within eps)
  // and their footprints overlap.
  const supporters = new Map<string, { id: string; area: number }[]>()
  for (const a of entries) {
    const list: { id: string; area: number }[] = []
    if (a.box.z > eps) {
      for (const b of entries) {
        if (a === b) continue
        if (Math.abs(b.box.z + b.box.dz - a.box.z) > eps) continue
        const area = footprintOverlap(a.box, b.box)
        if (area > 0) list.push({ id: b.p.id, area })
      }
    }
    supporters.set(a.p.id, list)
  }

  // --- Minimum support ---
  for (const { p, box } of entries) {
    if (box.z <= eps) continue // on the floor: fully supported
    const base = box.dx * box.dy
    const supported = supporters.get(p.id)!.reduce((s, x) => s + x.area, 0)
    const ratio = base > 0 ? supported / base : 0
    if (ratio + 1e-9 < opts.minSupportRatio) {
      err({
        code: 'INSUFFICIENT_SUPPORT',
        ids: [p.id],
        message: `${p.id} has ${(ratio * 100).toFixed(0)}% of its base supported; at least ${(opts.minSupportRatio * 100).toFixed(0)}% is required.`,
      })
    }
  }

  // --- Fragile and heavy-on-light rules (direct contact only) ---
  const byId = new Map(entries.map((e) => [e.p.id, e]))
  for (const a of entries) {
    for (const s of supporters.get(a.p.id)!) {
      const below = byId.get(s.id)!
      if (below.item.fragile && !a.item.fragile) {
        err({
          code: 'NON_FRAGILE_ON_FRAGILE',
          ids: [a.p.id, below.p.id],
          message: `${a.p.id} (not fragile) rests on fragile ${below.p.id}.`,
        })
      }
      if (a.item.weight > below.item.weight) {
        warn({
          code: 'HEAVY_ON_LIGHT',
          ids: [a.p.id, below.p.id],
          message: `${a.p.id} (${a.item.weight} kg) rests on lighter ${below.p.id} (${below.item.weight} kg).`,
        })
      }
    }
  }

  // --- Crush limit: push weight down the support graph, top to bottom. ---
  // Each box passes its own weight plus everything it carries to the boxes under it,
  // split in proportion to contact area. A box's "load on top" is what it receives.
  const loadOnTop: Record<string, number> = {}
  for (const e of entries) loadOnTop[e.p.id] = 0
  const topDown = [...entries].sort((a, b) => b.box.z - a.box.z)
  for (const e of topDown) {
    const sup = supporters.get(e.p.id)!
    const total = sup.reduce((s, x) => s + x.area, 0)
    if (total <= 0) continue // on the floor, or floating (already flagged)
    const down = e.item.weight + loadOnTop[e.p.id]
    for (const s of sup) loadOnTop[s.id] += (down * s.area) / total
  }
  for (const { p, item } of entries) {
    if (loadOnTop[p.id] > item.crushLimit + 1e-6) {
      err({
        code: 'CRUSH_LIMIT',
        ids: [p.id],
        message: `${p.id} carries ${loadOnTop[p.id].toFixed(1)} kg on top; its crush limit is ${item.crushLimit} kg.`,
      })
    }
  }

  // --- Payload ---
  const totalWeight = entries.reduce((s, e) => s + e.item.weight, 0)
  if (totalWeight > space.maxPayload + 1e-6) {
    err({
      code: 'OVER_PAYLOAD',
      ids: [],
      message: `Total load ${totalWeight.toFixed(1)} kg exceeds the ${space.name} payload of ${space.maxPayload} kg.`,
    })
  }

  // --- Balance (centre of gravity), a warning ---
  let centreOfGravity: ValidationResult['stats']['centreOfGravity'] = null
  if (totalWeight > 0) {
    const cog = { x: 0, y: 0, z: 0 }
    for (const { item, box } of entries) {
      cog.x += item.weight * (box.x + box.dx / 2)
      cog.y += item.weight * (box.y + box.dy / 2)
      cog.z += item.weight * (box.z + box.dz / 2)
    }
    cog.x /= totalWeight
    cog.y /= totalWeight
    cog.z /= totalWeight
    centreOfGravity = cog
    if (space.balance) {
      const lenOff = Math.abs(cog.x - space.length / 2) / space.length
      const widOff = Math.abs(cog.y - space.width / 2) / space.width
      if (lenOff > space.balance.maxLengthOffset + 1e-9) {
        warn({
          code: 'UNBALANCED_LENGTH',
          ids: [],
          message: `Centre of gravity is ${(lenOff * 100).toFixed(0)}% of the length from the centre (limit ${(space.balance.maxLengthOffset * 100).toFixed(0)}%).`,
        })
      }
      if (widOff > space.balance.maxWidthOffset + 1e-9) {
        warn({
          code: 'UNBALANCED_WIDTH',
          ids: [],
          message: `Centre of gravity is ${(widOff * 100).toFixed(0)}% of the width from the centre (limit ${(space.balance.maxWidthOffset * 100).toFixed(0)}%).`,
        })
      }
    }
  }

  const usedVolume = entries.reduce((s, e) => s + volume(e.box), 0)
  const spaceVolume = space.length * space.width * space.height

  return {
    valid: !violations.some((v) => v.severity === 'error'),
    violations,
    stats: {
      totalWeight,
      centreOfGravity,
      volumeUtilisation: spaceVolume > 0 ? usedVolume / spaceVolume : 0,
      loadOnTop,
    },
  }
}
