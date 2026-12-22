import { footprintOverlap, overlap1D, toBox, type Box } from './geometry'
import { DEFAULT_VALIDATION_OPTIONS, type ItemType, type Placement, type SpacePreset } from './types'

export interface LoadingSequence {
  /** Box ids in the order a person should load them. */
  order: string[]
  /** Boxes that cannot be slid in from the door because an earlier box is in the way. */
  liftOver: string[]
}

/**
 * The order to load a finished plan in. It is not the packer's order, which goes from heavy to light
 * and would let a box near the door block one behind it.
 *
 * A box is ready when everything it rests on is loaded and it is not in the way of a box still to
 * come, meaning one nearer the front wall at the same height and width. Among the ready boxes the
 * one nearest the front wall goes first, then the lowest, then the leftmost. A pallet is open on
 * every side, so there only the "rests on" rule applies.
 *
 * `alreadyLoaded` boxes are already in, in that order, and stay at the start.
 */
export function loadingSequence(placements: Placement[], catalog: ItemType[], space: SpacePreset, alreadyLoaded: string[] = []): LoadingSequence {
  const eps = DEFAULT_VALIDATION_OPTIONS.epsilon
  const items = new Map(catalog.map((i) => [i.sku, i]))
  const boxes = placements.map((p) => {
    const item = items.get(p.sku)
    if (!item) throw new Error(`Unknown SKU ${p.sku}`)
    return { id: p.id, box: toBox(p, item) }
  })

  const restsOn = (a: Box, b: Box) => Math.abs(b.z + b.dz - a.z) <= eps && a.z > eps && footprintOverlap(a, b) > 0
  /** True when b stands between a's place and the door. */
  const blocks = (b: Box, a: Box) =>
    space.kind !== 'pallet' && b.x >= a.x + a.dx - eps &&
    overlap1D(a.y, a.y + a.dy, b.y, b.y + b.dy) > eps && overlap1D(a.z, a.z + a.dz, b.z, b.z + b.dz) > eps

  const nodes = boxes.map((n) => ({
    ...n,
    supports: boxes.filter((m) => m !== n && restsOn(n.box, m.box)).map((m) => m.id),
    behind: boxes.filter((m) => m !== n && blocks(n.box, m.box)).map((m) => m.id),
    blockers: boxes.filter((m) => m !== n && blocks(m.box, n.box)).map((m) => m.id),
  }))
  nodes.sort((a, b) => a.box.x - b.box.x || a.box.z - b.box.z || a.box.y - b.box.y || (a.id < b.id ? -1 : 1))

  const loaded = new Set<string>()
  const order: string[] = []
  const liftOver: string[] = []
  const load = (n: (typeof nodes)[number]) => {
    if (n.blockers.some((id) => loaded.has(id))) liftOver.push(n.id)
    loaded.add(n.id)
    order.push(n.id)
  }
  for (const id of alreadyLoaded) load(nodes.find((n) => n.id === id)!)
  while (order.length < nodes.length) {
    const left = nodes.filter((n) => !loaded.has(n.id))
    const supported = left.filter((n) => n.supports.every((id) => loaded.has(id)))
    // Two boxes can in theory block each other. Then the support rule still holds and one is lifted over.
    load(supported.find((n) => n.behind.every((id) => loaded.has(id))) ?? supported[0] ?? left[0])
  }
  return { order, liftOver }
}
