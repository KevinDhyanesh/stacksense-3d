import { footprintOverlap, toBox, type Box } from './geometry'
import { packBoxes, skuOf, sortForPacking } from './packer'
import { loadingSequence, type LoadingSequence } from './sequence'
import { DEFAULT_VALIDATION_OPTIONS, type ItemType, type Placement, type SpacePreset } from './types'
import { validatePlan } from './validator'

/** A plan that is partly loaded. */
export interface PartLoad {
  placements: Placement[]
  /** Loading order of the current plan. */
  order: string[]
  /** Boxes the current plan has no room for. */
  unplaced: string[]
  /** Boxes already loaded, in the order they went in. They never move. */
  confirmed: string[]
  items: ItemType[]
  space: SpacePreset
}

/** Some boxes of one product turn out to be missing. */
export interface MissingInput extends PartLoad {
  sku: string
  count: number
}

export interface Replan extends LoadingSequence {
  placements: Placement[]
  unplaced: string[]
  /** 'dependency' = only what lost its support was planned again; 'full' = everything not loaded was. */
  method: 'dependency' | 'full'
  /** Boxes that stand somewhere the old plan had none of their kind. */
  changed: string[]
  /** Boxes that had a place before and have none now. */
  lost: string[]
  /** Box positions tried and "rests on" links followed, to compare the work done. */
  tried: number
  visited: number
  /** Share of the boxes that could have stayed but were planned again to find room for a fallen one. */
  widened: number
}

/** Moves smaller than this (mm) are not worth calling a change. */
const SAME_PLACE = 50

/** How many boxes of a product can still be missing: all that are not loaded yet. */
export function notLoaded({ placements, unplaced, confirmed, sku }: Pick<MissingInput, 'placements' | 'unplaced' | 'confirmed' | 'sku'>): number {
  return placements.filter((p) => p.sku === sku && !confirmed.includes(p.id)).length + unplaced.filter((id) => skuOf(id) === sku).length
}

/**
 * Approach A: keep the loaded boxes and plan every other box again.
 *
 * The old plan was centred after packing, so A starts from the corner of that plan, not of the vehicle.
 * Otherwise it would move boxes only because of the centring, which would make it look worse than it is.
 */
export function replanFull(input: MissingInput): Replan {
  const { order, unplaced, confirmed, sku, count } = input
  const spare = takeSpare(unplaced, sku, count)
  const waiting = order.slice(confirmed.length)
  const gone = new Set(waiting.filter((id) => skuOf(id) === sku).slice(-(count - spare.taken) || waiting.length))
  return planAgain(input, [...waiting.filter((id) => !gone.has(id)), ...spare.left], input.placements.filter((p) => confirmed.includes(p.id)), confirmed)
}

/** Plans every box in `todo` again around the ones already in the vehicle. */
export function planAgain(load: PartLoad, todo: string[], inside: Placement[], loaded: string[]): Replan {
  const { placements, items, space } = load
  const run = (corner?: { x: number; y: number }) => packBoxes(sortForPacking(todo.map((id) => box(id, items))), space, {
    fixed: inside, loaded, items, corner,
  })
  let packed = run({ x: Math.min(...placements.map((p) => p.x)), y: Math.min(...placements.map((p) => p.y)) })
  if (packed.unplaced.length > 0) {
    // The strip in front of or beside the old plan may be just what is needed.
    const wider = run()
    const tried = packed.tried + wider.tried
    packed = { ...(wider.unplaced.length < packed.unplaced.length ? wider : packed), tried }
  }
  return finish(load, packed.placements, packed.unplaced, 'full', packed.tried, 0, loaded)
}

/**
 * Approach C: follow the "rests on" links up from the gap and plan again only what lost its support.
 *
 * Boxes of one product are interchangeable, so the gap is put where it disturbs least. The whole plan
 * is checked afterwards. When that fails, or a box loses its place, full replanning is tried too.
 */
export function replanMissing(input: MissingInput): Replan {
  const { placements, order, unplaced, confirmed, items, space, sku, count } = input
  const spare = takeSpare(unplaced, sku, count)
  const graph = restsOnGraph(placements, items)
  const locked = new Set(confirmed)
  let visited = 0

  let gone = new Set<string>()
  let fallen = new Set<string>()
  for (let n = spare.taken; n < count; n++) {
    let best: { id: string; fallen: Set<string> } | null = null
    // From the last box to load, so that a tie leaves the earlier steps as they are.
    for (const id of [...order].reverse()) {
      if (skuOf(id) !== sku || locked.has(id) || gone.has(id)) continue
      const result = fallsWithout(new Set([...gone, id]), graph)
      visited += result.visited
      if (!best || result.fallen.size < best.fallen.size) best = { id, fallen: result.fallen }
    }
    if (!best) break
    gone = new Set([...gone, best.id])
    fallen = best.fallen
  }

  const off = relieve(placements, new Set([...gone, ...fallen]), graph, confirmed, items, space)
  fallen = new Set([...off].filter((id) => !gone.has(id)))
  const keep = placements.filter((p) => !off.has(p.id))
  return placeFallen(input, [...fallen], spare.left, keep, confirmed, visited, () => replanFull(input))
}

/** When a fallen box finds no place, this share of the boxes still to load is planned again with it, last ones first. */
const WIDEN = [0, 0.25, 0.5, 0.75]

/**
 * Finds new places for the fallen boxes, then for those that had no room.
 *
 * If one is left over, the region is widened from the end of the loading order. Nothing kept rests on
 * those boxes, because a box is always loaded after what is under it. The search stops as soon as every box that
 * had a place has one again, even if a box that never had room could be fitted by changing more. The last resort is A.
 */
export function placeFallen(load: PartLoad, fallen: string[], hadNoRoom: string[], keep: Placement[], loaded: string[], visited: number, planFull: () => Replan): Replan {
  const { items, space } = load
  const waiting = hadNoRoom.map((id) => box(id, items))
  const kept = loadingSequence(keep, items, space, loaded).order.slice(loaded.length)
  let tried = 0
  const sound: Replan[] = []
  const consider = (r: Replan) => {
    tried += r.tried
    const ok = validatePlan(r.placements, items, space).valid
    if (ok) sound.push(r)
    return ok
  }
  for (const share of WIDEN) {
    const also = share === 0 ? [] : kept.slice(-Math.ceil(kept.length * share))
    const again = sortForPacking([...fallen, ...also].map((id) => box(id, items)))
    const packed = packBoxes([...again, ...waiting], space, { fixed: keep.filter((p) => !also.includes(p.id)), loaded, items })
    const result = { ...finish(load, packed.placements, packed.unplaced, 'dependency', packed.tried, visited, loaded), widened: share }
    if (consider(result) && result.lost.length === 0) return { ...result, tried }
  }
  const full = planFull()
  consider(full)
  // Fewest left out first, then fewest changed. The sort keeps the narrower region on a tie.
  const [best = full] = sound.sort((x, y) => x.unplaced.length - y.unplaced.length || x.changed.length - y.changed.length)
  return { ...best, tried, visited }
}

const box = (id: string, items: ItemType[]) => ({ id, item: items.find((i) => i.sku === skuOf(id))! })

/** Missing boxes come first from those that had no room, because leaving them out changes nothing. */
function takeSpare(unplaced: string[], sku: string, count: number) {
  const spare = unplaced.filter((id) => skuOf(id) === sku).slice(0, count)
  return { taken: spare.length, left: unplaced.filter((id) => !spare.includes(id)) }
}

export interface Graph {
  boxes: Map<string, Box>
  /** For each box, the boxes directly under it with contact area, and the boxes directly on it. */
  under: Map<string, { id: string; area: number }[]>
  above: Map<string, string[]>
}

export function restsOnGraph(placements: Placement[], items: ItemType[]): Graph {
  const eps = DEFAULT_VALIDATION_OPTIONS.epsilon
  const boxes = new Map(placements.map((p) => [p.id, toBox(p, items.find((i) => i.sku === p.sku)!)]))
  const under: Graph['under'] = new Map()
  const above: Graph['above'] = new Map(placements.map((p) => [p.id, []]))
  for (const [id, a] of boxes) {
    const below = a.z <= eps ? [] : [...boxes].filter(([, b]) => Math.abs(b.z + b.dz - a.z) <= eps && footprintOverlap(a, b) > 0)
    under.set(id, below.map(([other, b]) => ({ id: other, area: footprintOverlap(a, b) })))
    for (const [other] of below) above.get(other)!.push(id)
  }
  return { boxes, under, above }
}

/** Boxes that cannot stay when `gone` are left out, because too little is left under them. Boxes in `loaded` always stay. */
export function fallsWithout(gone: Set<string>, { boxes, under, above }: Graph, loaded: string[] = []) {
  const fallen = new Set<string>()
  const queue = [...gone]
  let visited = 0
  while (queue.length > 0) {
    for (const id of above.get(queue.shift()!)!) {
      visited++
      if (gone.has(id) || fallen.has(id) || loaded.includes(id)) continue
      const b = boxes.get(id)!
      const held = under.get(id)!.filter((s) => !gone.has(s.id) && !fallen.has(s.id)).reduce((sum, s) => sum + s.area, 0)
      if (held + 1e-9 >= DEFAULT_VALIDATION_OPTIONS.minSupportRatio * b.dx * b.dy) continue
      fallen.add(id)
      queue.push(id)
    }
  }
  return { fallen, visited }
}

/**
 * Checks what is kept and takes off more until it is sound. The weight can go down another way than before,
 * so for an overloaded box that is everything above it. Loaded boxes stay. Returns all boxes taken off.
 */
export function relieve(places: Placement[], off: Set<string>, graph: Graph, loaded: string[], items: ItemType[], space: SpacePreset): Set<string> {
  const above = (id: string): string[] => graph.above.get(id)!.flatMap((a) => (off.has(a) ? [] : [a, ...above(a)]))
  for (;;) {
    const errors = validatePlan(places.filter((p) => !off.has(p.id)), items, space).violations.filter((v) => v.severity === 'error')
    const more = errors.flatMap((v) => (v.code === 'CRUSH_LIMIT' ? above(v.ids[0]) : v.ids.slice(0, 1))).filter((id) => !loaded.includes(id))
    if (more.length === 0) return off
    const gone = new Set([...off, ...more])
    off = new Set([...gone, ...fallsWithout(gone, graph, loaded).fallen])
  }
}

function finish(load: PartLoad, placements: Placement[], unplaced: string[], method: Replan['method'], tried: number, visited: number, loaded: string[]): Replan {
  const had = new Set(load.placements.map((p) => p.id))
  const hadNoRoom = new Set(load.unplaced)
  return {
    placements, unplaced, method, tried, visited, widened: method === 'full' ? 1 : 0,
    changed: changedPlaces(load.placements, placements).filter((id) => !hadNoRoom.has(id) && !loaded.includes(id)),
    lost: unplaced.filter((id) => had.has(id)),
    ...loadingSequence(placements, load.items, load.space, loaded),
  }
}

/** Boxes of the new plan with no box of the same product planned there before, standing the same way. */
export function changedPlaces(before: Placement[], after: Placement[]): string[] {
  const free = [...before]
  const near = (a: Placement, b: Placement) =>
    a.sku === b.sku && a.orientation === b.orientation && Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.z - b.z)) <= SAME_PLACE
  return after.filter((p) => {
    const i = free.findIndex((q) => near(p, q))
    if (i >= 0) free.splice(i, 1)
    return i < 0
  }).map((p) => p.id)
}
