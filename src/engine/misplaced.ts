import { boxesIntersect, footprintOverlap, orientedDims, overlap1D, toBox, type Box } from './geometry'
import { skuOf } from './packer'
import { fallsWithout, placeFallen, planAgain, restsOnGraph, type PartLoad, type Replan } from './replan'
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

  const fit = (v: number, max: number) => (v < 0 && v >= -ROUGH ? 0 : v > max && v <= max + ROUGH ? max : v)
  const box: Box = { x: fit(spot.x, space.length - size.dx), y: fit(spot.y, space.width - size.dy), z: 0, ...size }
  const outside = (b: Box) => b.x < -EPS || b.y < -EPS || b.x + b.dx > space.length + EPS || b.y + b.dy > space.width + EPS
  if (outside(box)) return { problem: `That is outside the ${space.kind}. Check the distances.` }

  if (spot.on === 'boxes') {
    const under = inside.map(boxOf).filter((b) => overlaps(box, b).x > ROUGH && overlaps(box, b).y > ROUGH)
    if (under.length === 0) return { problem: 'No loaded box is under that place. Check the distances, or choose the floor.' }
    box.z = Math.max(...under.map((b) => b.z + b.dz))
    if (box.z + box.dz > space.height + EPS) return { problem: 'It would stand too high there.' }
  }
  for (const other of inside.map(boxOf)) {
    const o = overlaps(box, other)
    if (o.x <= EPS || o.y <= EPS || o.z <= EPS) continue
    if (o.x <= ROUGH && o.x <= o.y) box.x = box.x < other.x ? other.x - box.dx : other.x + other.dx
    else if (o.y <= ROUGH) box.y = box.y < other.y ? other.y - box.dy : other.y + other.dy
  }
  const hit = inside.find((p) => boxesIntersect(box, boxOf(p), EPS))
  if (hit) return { problem: `Step ${order.indexOf(hit.id) + 1} is already there. Check the distances, or say it stands on other boxes.` }
  if (outside(box)) return { problem: `There is no room for it there. Check the distances.` }

  const placement: Placement = { id, sku: item.sku, x: box.x, y: box.y, z: box.z, orientation: spot.orientation }
  const error = validatePlan([...inside, placement], items, space).violations.find((v) => v.severity === 'error')
  if (!error) return { placement }
  const why = {
    INSUFFICIENT_SUPPORT: 'too much of its base hangs over the edge',
    CRUSH_LIMIT: 'it is too heavy for a box below it',
    NON_FRAGILE_ON_FRAGILE: 'it stands on a fragile box',
    ORIENTATION_NOT_ALLOWED: 'it must not be turned that way',
  }[error.code as string] ?? 'it breaks a loading rule'
  return { problem: `Not safe there: ${why}. Move the box.` }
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
  const a = toBox(actual, items.find((i) => i.sku === actual.sku)!)
  const inside = inVehicle(load, actual)
  const waiting = placements.filter((p) => !loaded.includes(p.id))
  const GAP = `${actual.sku}#gap`
  let visited = 0

  const clashes = (p: Placement) => {
    const b = toBox(p, items.find((i) => i.sku === p.sku)!)
    const o = overlaps(a, b)
    const shutIn = space.kind !== 'pallet' && a.x >= b.x + b.dx - EPS && o.y > EPS && o.z > EPS
    const under = a.z > EPS && Math.abs(b.z + b.dz - a.z) <= EPS && footprintOverlap(a, b) > 0
    return shutIn || under || boxesIntersect(a, b, EPS)
  }
  const option = (spareId: string) => {
    // The copy whose place is given up moves to the planned place of the misplaced box.
    const places = waiting.map((p) => (p.id === spareId ? { ...planned, id: p.id } : p))
    const gap = { ...(spareId === actual.id ? planned : placements.find((p) => p.id === spareId)!), id: GAP }
    const graph = restsOnGraph([...inside, ...places, gap], items)
    const gone = new Set([GAP, ...places.filter(clashes).map((p) => p.id)])
    const walk = (all: boolean) => {
      const r = fallsWithout(gone, graph, all, all ? [actual.id] : [])
      visited += r.visited
      return new Set([...gone, ...r.fallen])
    }
    return { places, walk, off: walk(false) }
  }

  let best = option(actual.id)
  for (const id of [...order].reverse()) {
    if (skuOf(id) !== actual.sku || loaded.includes(id)) continue
    const other = option(id)
    if (other.off.size < best.off.size) best = other
  }
  let off = best.off
  const keep = () => [...inside, ...best.places.filter((p) => !off.has(p.id))]
  if (!validatePlan(keep(), items, space).valid) off = best.walk(true)
  const fallen = [...off].filter((id) => id !== GAP)
  return placeFallen(load, fallen, unplaced, keep(), loaded, visited, () => replanMisplacedFull(load, actual))
}
