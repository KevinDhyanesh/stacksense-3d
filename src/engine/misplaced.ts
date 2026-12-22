import { boxesIntersect, footprintOverlap, orientedDims, overlap1D, toBox, type Box } from './geometry'
import { skuOf } from './packer'
import { fallsWithout, placeFallen, planAgain, relieve, restsOnGraph, type PartLoad, type Replan } from './replan'
import { DEFAULT_VALIDATION_OPTIONS, type Orientation, type Placement } from './types'
import { validatePlan } from './validator'

const EPS = DEFAULT_VALIDATION_OPTIONS.epsilon
/** Hand measurements are this rough (mm). Smaller overlaps are closed up until the boxes touch. */
const ROUGH = 30

/** Where a loader says a box is: its front left corner (mm), and what it stands on. */
export interface Spot {
  x: number
  y: number
  on: 'floor' | 'boxes'
  orientation: Orientation
}

const overlaps = (a: Box, b: Box) => ({
  x: overlap1D(a.x, a.x + a.dx, b.x, b.x + b.dx),
  y: overlap1D(a.y, a.y + a.dy, b.y, b.y + b.dy),
  z: overlap1D(a.z, a.z + a.dz, b.z, b.z + b.dz),
})

/** The exact place for a rough spot, or why the box cannot stay there. */
export function whereItStands(load: PartLoad, id: string, spot: Spot): { placement: Placement } | { problem: string } {
  const { placements, confirmed, order, items, space } = load
  const item = items.find((i) => i.sku === skuOf(id))!
  const size = orientedDims(item, spot.orientation)
  const inside = placements.filter((p) => confirmed.includes(p.id))
  const boxOf = (p: Placement) => toBox(p, items.find((i) => i.sku === p.sku)!)
  if (![spot.x, spot.y].every(Number.isFinite)) return { problem: 'Fill in both distances.' }

  const rough: Box = { x: spot.x, y: spot.y, z: 0, ...size }
  const outside = (b: Box, by: number) => b.x < -by || b.y < -by || b.x + b.dx > space.length + by || b.y + b.dy > space.width + by
  if (outside(rough, ROUGH)) return { problem: `That is outside the ${space.kind}. Check the distances.` }

  const loaded = inside.map((p) => ({ id: p.id, box: boxOf(p) }))
  if (spot.on === 'boxes') {
    const under = loaded.filter((l) => overlaps(rough, l.box).x > ROUGH && overlaps(rough, l.box).y > ROUGH)
    if (under.length === 0) return { problem: 'No loaded box is under that place. Check the distances, or choose the floor.' }
    rough.z = Math.max(...under.map((l) => l.box.z + l.box.dz))
    if (rough.z + rough.dz > space.height + EPS) return { problem: 'It would stand too high there.' }
  }

  // Every way to close up to a wall or a neighbour within the measuring error. A box still to come counts as a
  // neighbour too, so that a centimetre of error does not push it out of its place.
  const planned = placements.filter((p) => p.id !== id && !confirmed.includes(p.id)).map(boxOf)
  const near = [...loaded.map((l) => l.box), ...planned].filter((b) => overlap1D(rough.z, rough.z + rough.dz, b.z, b.z + b.dz) > EPS)
  const within = (from: number, to: number[]) => [...new Set([from, ...to.filter((v) => Math.abs(v - from) <= ROUGH)])]
  const xs = within(rough.x, [0, space.length - size.dx, ...near.flatMap((b) => [b.x - size.dx, b.x + b.dx])])
  const ys = within(rough.y, [0, space.width - size.dy, ...near.flatMap((b) => [b.y - size.dy, b.y + b.dy])])
  const choices = xs.flatMap((x) => ys.map((y) => ({ ...rough, x, y })))
    .filter((b) => !outside(b, EPS) && !loaded.some((l) => boxesIntersect(b, l.box, EPS)))
    .map((b) => ({ box: b, inTheWay: planned.filter((p) => boxesIntersect(b, p, EPS)).length, shift: Math.abs(b.x - rough.x) + Math.abs(b.y - rough.y) }))
    .sort((a, b) => a.inTheWay - b.inTheWay || a.shift - b.shift)
  if (choices.length === 0) {
    const hit = loaded.find((l) => boxesIntersect(rough, l.box, EPS))
    return { problem: hit ? `Step ${order.indexOf(hit.id) + 1} is already there. Check the distances, or say it stands on other boxes.` : 'There is no room for it there. Check the distances.' }
  }

  let problem = ''
  for (const { box } of choices.slice(0, 12)) {
    const placement: Placement = { id, sku: item.sku, x: box.x, y: box.y, z: box.z, orientation: spot.orientation }
    const error = validatePlan([...inside, placement], items, space).violations.find((v) => v.severity === 'error')
    if (!error) return { placement }
    const why = {
      INSUFFICIENT_SUPPORT: 'too much of its base hangs over the edge',
      CRUSH_LIMIT: 'it is too heavy for a box below it',
      NON_FRAGILE_ON_FRAGILE: 'it stands on a fragile box',
      ORIENTATION_NOT_ALLOWED: 'it must not be turned that way',
    }[error.code as string] ?? 'it breaks a loading rule'
    problem ||= `Not safe there: ${why}. Move the box.`
  }
  return { problem }
}

const unloadedBut = ({ order, confirmed, unplaced }: PartLoad, id: string) => [...order.slice(confirmed.length), ...unplaced].filter((other) => other !== id)
const inVehicle = ({ placements, confirmed }: PartLoad, actual: Placement) => [...placements.filter((p) => confirmed.includes(p.id)), actual]

/** Approach A: lock the box where it is and plan every other box again. `actual` comes from whereItStands. */
export function replanMisplacedFull(load: PartLoad, actual: Placement): Replan {
  return planAgain(load, unloadedBut(load, actual.id), inVehicle(load, actual), [...load.confirmed, actual.id])
}

/**
 * Approach C: lock the box where it is and re-place only the boxes it is in the way of, those it shuts in,
 * and those that lose their support because of it.
 *
 * One planned place of the product is now not needed. Copies are interchangeable, so it can be the box's
 * own place or that of another copy, whichever disturbs fewer boxes.
 */
export function replanMisplaced(load: PartLoad, actual: Placement): Replan {
  const { placements, confirmed, order, unplaced, items, space } = load
  const loaded = [...confirmed, actual.id]
  const planned = placements.find((p) => p.id === actual.id)!
  const inside = inVehicle(load, actual)
  const waiting = placements.filter((p) => !loaded.includes(p.id))
  const GAP = `${actual.sku}#gap`
  let visited = 0

  const boxOf = (p: Placement) => toBox(p, items.find((i) => i.sku === p.sku)!)
  const insideBoxes = inside.map(boxOf)
  // Checked against every loaded box, because a place passed on to another copy may be shut in by any of them.
  const clashes = (p: Placement) => insideBoxes.some((a) => {
    const b = boxOf(p)
    const o = overlaps(a, b)
    const shutIn = space.kind !== 'pallet' && a.x >= b.x + b.dx - EPS && o.y > EPS && o.z > EPS
    const under = a.z > EPS && Math.abs(b.z + b.dz - a.z) <= EPS && footprintOverlap(a, b) > 0
    return shutIn || under || boxesIntersect(a, b, EPS)
  })
  const option = (spareId: string) => {
    // The copy whose place is given up moves to the planned place of the misplaced box.
    const places = waiting.map((p) => (p.id === spareId ? { ...planned, id: p.id } : p))
    const gap = { ...(spareId === actual.id ? planned : placements.find((p) => p.id === spareId)!), id: GAP }
    const graph = restsOnGraph([...inside, ...places, gap], items)
    const gone = new Set([GAP, ...places.filter(clashes).map((p) => p.id)])
    const r = fallsWithout(gone, graph, loaded)
    visited += r.visited
    return { places, graph, off: new Set([...gone, ...r.fallen]) }
  }

  let best = option(actual.id)
  for (const id of [...order].reverse()) {
    if (skuOf(id) !== actual.sku || loaded.includes(id)) continue
    const other = option(id)
    if (other.off.size < best.off.size) best = other
  }
  const off = relieve([...inside, ...best.places], best.off, best.graph, loaded, items, space)
  const keep = [...inside, ...best.places.filter((p) => !off.has(p.id))]
  const fallen = [...off].filter((id) => id !== GAP)
  return placeFallen(load, fallen, unplaced, keep, loaded, visited, () => replanMisplacedFull(load, actual))
}
