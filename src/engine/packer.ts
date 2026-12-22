import { footprintOverlap, orientedDims, overlap1D, type Box } from './geometry'
import {
  DEFAULT_VALIDATION_OPTIONS,
  type ItemType,
  type Orientation,
  type Placement,
  type SpacePreset,
  type ValidationOptions,
} from './types'

/** One line of the load: a catalog item and how many of it. */
export interface LoadLine {
  item: ItemType
  quantity: number
}

export interface PackResult {
  placements: Placement[]
  /** Box ids that could not be placed, in packing order. */
  unplaced: string[]
  /** Box ids in the order the packer placed them. For the order to load in, see loadingSequence. */
  order: string[]
  /** How many positions were tried, to compare the work different approaches do. */
  tried: number
}

export interface PackOptions extends Partial<ValidationOptions> {
  /** Shift the finished load so its centre of gravity is as close to the middle as the walls allow. Default true. */
  centreLoad?: boolean
  /** Boxes that keep their place. The rest is packed around them, and the load is not centred. */
  fixed?: Placement[]
  /** Where to start from, in place of the front left corner. The load is then not centred. */
  corner?: { x: number; y: number }
  /** Ids of fixed boxes already in the vehicle. New boxes must be reachable from the door past them. */
  loaded?: string[]
}

export interface PackBox {
  id: string
  item: ItemType
}

interface Placed {
  id: string
  item: ItemType
  box: Box
  orientation: Orientation
  /** Boxes directly underneath, with contact area (mm²). */
  supporters: { id: string; area: number }[]
}

interface Candidate {
  x: number
  y: number
  z: number
  orientation: Orientation
  dx: number
  dy: number
  dz: number
  supporters: { id: string; area: number }[]
}

/**
 * Packing order: heavy, sturdy boxes first so they end up low; fragile boxes last so they end
 * up on top. Within a group, heavier first, then larger base, then sku and copy number so the
 * order is fully deterministic.
 */
export function packingOrder(lines: LoadLine[]): PackBox[] {
  const boxes: PackBox[] = []
  for (const { item, quantity } of lines) {
    for (let n = 1; n <= quantity; n++) boxes.push({ id: `${item.sku}#${n}`, item })
  }
  return sortForPacking(boxes)
}

/** Product of a box id, e.g. "SKU123" for "SKU123#2". */
export const skuOf = (id: string) => id.slice(0, id.lastIndexOf('#'))
const copyOf = (id: string) => Number(id.slice(id.lastIndexOf('#') + 1))

export function sortForPacking(boxes: PackBox[]): PackBox[] {
  return [...boxes].sort((a, b) => {
    if (a.item.fragile !== b.item.fragile) return a.item.fragile ? 1 : -1
    if (a.item.weight !== b.item.weight) return b.item.weight - a.item.weight
    const baseA = a.item.length * a.item.width
    const baseB = b.item.length * b.item.width
    if (baseA !== baseB) return baseB - baseA
    if (a.item.sku !== b.item.sku) return a.item.sku < b.item.sku ? -1 : 1
    return copyOf(a.id) - copyOf(b.id)
  })
}

/**
 * Greedy extreme-point packer.
 *
 * Boxes go in one at a time in `packingOrder`. Each box is tried at every extreme point (a corner
 * left by the boxes already placed) in every allowed orientation. A candidate is kept only if it
 * passes the same rules the validator enforces: inside the space, no overlap, enough support,
 * no non-fragile on fragile, crush limits of every box underneath, and the payload. Among the
 * feasible candidates the lowest wins (then frontmost, then leftmost, then the flattest
 * orientation), which keeps heavy boxes low and builds the load floor-first.
 *
 * Every result must still pass `validatePlan`; the stress tests check that.
 */
export function pack(lines: LoadLine[], space: SpacePreset, options: PackOptions = {}): PackResult {
  return packBoxes(packingOrder(lines), space, options)
}

/** Packs boxes in the order given, around `fixed` boxes when there are any. The result includes the fixed boxes. */
export function packBoxes(boxes: PackBox[], space: SpacePreset, options: PackOptions & { items?: ItemType[] } = {}): PackResult {
  const opts = { ...DEFAULT_VALIDATION_OPTIONS, ...options }
  const eps = opts.epsilon
  const placed: Placed[] = []
  const byId = new Map<string, Placed>()
  const loadOnTop = new Map<string, number>()
  const unplaced: string[] = []
  let totalWeight = 0
  const start = options.corner ?? { x: 0, y: 0 }
  let points: { x: number; y: number; z: number }[] = [{ ...start, z: 0 }]
  let tried = 0

  const fixed = options.fixed ?? []
  const loaded = new Set(space.kind === 'pallet' ? [] : options.loaded)
  const itemOf = new Map((options.items ?? []).map((i) => [i.sku, i]))
  for (const p of [...fixed].sort((a, b) => a.z - b.z)) {
    const item = itemOf.get(p.sku)
    if (!item) throw new Error(`Unknown SKU ${p.sku}`)
    const box = { x: p.x, y: p.y, z: p.z, ...orientedDims(item, p.orientation) }
    commit(p.id, item, { ...box, orientation: p.orientation, supporters: supportersOf(box) })
    // Fixed boxes may stand away from the walls, so also offer the floor level with the start.
    points.push({ x: box.x + box.dx, y: start.y, z: 0 }, { x: start.x, y: box.y + box.dy, z: 0 })
  }

  for (const { id, item } of boxes) {
    if (totalWeight + item.weight > space.maxPayload + 1e-6) {
      unplaced.push(id)
      continue
    }
    let best: Candidate | null = null
    for (const o of uniqueOrientations(item)) {
      const d = orientedDims(item, o)
      for (const pt of points) {
        if (best && better(best, { ...pt, ...d })) continue // cannot beat the current best
        const c = tryPlace(pt.x, pt.y, pt.z, o, d, item)
        if (c && (!best || better(c, best))) best = c
      }
    }
    if (!best) {
      unplaced.push(id)
      continue
    }
    commit(id, item, best)
  }

  const placements: Placement[] = placed.map((p) => ({
    id: p.id,
    sku: p.item.sku,
    x: p.box.x,
    y: p.box.y,
    z: p.box.z,
    orientation: p.orientation,
  }))
  if (fixed.length === 0 && !options.corner && (options.centreLoad ?? true)) centre(placements, placed, space)
  return { placements, unplaced, order: placed.map((p) => p.id), tried }

  // ---------------------------------------------------------------------------------------

  function better(a: { x: number; y: number; z: number; dz: number }, b: { x: number; y: number; z: number; dz: number }) {
    if (Math.abs(a.z - b.z) > eps) return a.z < b.z
    if (Math.abs(a.x - b.x) > eps) return a.x < b.x
    if (Math.abs(a.y - b.y) > eps) return a.y < b.y
    return a.dz < b.dz - eps
  }

  function tryPlace(
    x: number, y: number, z: number, o: Orientation,
    d: { dx: number; dy: number; dz: number }, item: ItemType,
  ): Candidate | null {
    tried++
    const box: Box = { x, y, z, ...d }
    // Bounds
    if (x + d.dx > space.length + eps || y + d.dy > space.width + eps || z + d.dz > space.height + eps) return null
    // Overlap, and no box may already rest on this one's top face (that would change the
    // load paths of boxes already placed, which this greedy packer does not re-check).
    for (const p of placed) {
      const ox = overlap1D(box.x, box.x + box.dx, p.box.x, p.box.x + p.box.dx)
      const oy = overlap1D(box.y, box.y + box.dy, p.box.y, p.box.y + p.box.dy)
      const oz = overlap1D(box.z, box.z + box.dz, p.box.z, p.box.z + p.box.dz)
      // A box already in the vehicle stands between this place and the door.
      if (oy > eps && oz > eps && p.box.x >= box.x + box.dx - eps && loaded.has(p.id)) return null
      if (ox <= 0 || oy <= 0) continue
      if (ox > eps && oy > eps && oz > eps) return null
      if (Math.abs(p.box.z - (box.z + box.dz)) <= eps) return null
    }
    // Support
    const supporters = supportersOf(box)
    if (z > eps) {
      const supported = supporters.reduce((s, x) => s + x.area, 0)
      if (supported + 1e-9 < opts.minSupportRatio * d.dx * d.dy) return null
      // Fragile rule
      if (!item.fragile && supporters.some((s) => byId.get(s.id)!.item.fragile)) return null
      // Crush limits along every load path below
      const delta = new Map<string, number>()
      spread(supporters, item.weight, delta)
      for (const [sid, add] of delta) {
        const below = byId.get(sid)!
        if ((loadOnTop.get(sid) ?? 0) + add > below.item.crushLimit + 1e-6) return null
      }
    }
    return { x, y, z, orientation: o, ...d, supporters }
  }

  /** Boxes directly under `box`, with contact area. None for a box on the floor. */
  function supportersOf(box: Box) {
    if (box.z <= eps) return []
    return placed
      .filter((p) => Math.abs(p.box.z + p.box.dz - box.z) <= eps)
      .map((p) => ({ id: p.id, area: footprintOverlap(box, p.box) }))
      .filter((s) => s.area > 0)
  }

  /** Push `amount` kg down through `supporters`, split by contact area, accumulating into `acc`. */
  function spread(supporters: { id: string; area: number }[], amount: number, acc: Map<string, number>) {
    const total = supporters.reduce((s, x) => s + x.area, 0)
    if (total <= 0) return
    for (const s of supporters) {
      const share = (amount * s.area) / total
      acc.set(s.id, (acc.get(s.id) ?? 0) + share)
      spread(byId.get(s.id)!.supporters, share, acc)
    }
  }

  function commit(id: string, item: ItemType, c: Candidate) {
    const p: Placed = {
      id, item, orientation: c.orientation, supporters: c.supporters,
      box: { x: c.x, y: c.y, z: c.z, dx: c.dx, dy: c.dy, dz: c.dz },
    }
    const delta = new Map<string, number>()
    spread(c.supporters, item.weight, delta)
    for (const [sid, add] of delta) loadOnTop.set(sid, (loadOnTop.get(sid) ?? 0) + add)
    loadOnTop.set(id, 0)
    placed.push(p)
    byId.set(id, p)
    totalWeight += item.weight
    // New extreme points: in front of, beside and on top of the new box.
    const b = p.box
    points.push({ x: b.x + b.dx, y: b.y, z: b.z }, { x: b.x, y: b.y + b.dy, z: b.z }, { x: b.x, y: b.y, z: b.z + b.dz })
    // Drop points that are now inside a box, and duplicates.
    const seen = new Set<string>()
    points = points.filter((pt) => {
      const key = `${pt.x},${pt.y},${pt.z}`
      if (seen.has(key)) return false
      seen.add(key)
      return !placed.some(
        (q) =>
          pt.x >= q.box.x - eps && pt.x < q.box.x + q.box.dx - eps &&
          pt.y >= q.box.y - eps && pt.y < q.box.y + q.box.dy - eps &&
          pt.z >= q.box.z - eps && pt.z < q.box.z + q.box.dz - eps,
      )
    })
  }
}

/** Allowed orientations, without duplicates that give the same box (e.g. a square base). */
export function uniqueOrientations(item: ItemType): Orientation[] {
  const seen = new Set<string>()
  const out: Orientation[] = []
  for (const o of item.allowedOrientations) {
    const d = orientedDims(item, o)
    const key = `${d.dx},${d.dy},${d.dz}`
    if (!seen.has(key)) {
      seen.add(key)
      out.push(o)
    }
  }
  return out
}

/**
 * Slide the whole load along the floor so its centre of gravity is as close to the middle as
 * the walls allow. Moving every box by the same amount keeps every contact, so the plan stays
 * valid. Shifts are rounded to whole millimetres.
 */
function centre(placements: Placement[], placed: Placed[], space: SpacePreset) {
  if (!space.balance || placed.length === 0) return
  let w = 0, cx = 0, cy = 0
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
  for (const p of placed) {
    w += p.item.weight
    cx += p.item.weight * (p.box.x + p.box.dx / 2)
    cy += p.item.weight * (p.box.y + p.box.dy / 2)
    minX = Math.min(minX, p.box.x)
    maxX = Math.max(maxX, p.box.x + p.box.dx)
    minY = Math.min(minY, p.box.y)
    maxY = Math.max(maxY, p.box.y + p.box.dy)
  }
  if (w <= 0) return
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
  const sx = Math.trunc(clamp(space.length / 2 - cx / w, -minX, space.length - maxX))
  const sy = Math.trunc(clamp(space.width / 2 - cy / w, -minY, space.width - maxY))
  for (const p of placements) {
    p.x += sx
    p.y += sy
  }
}
