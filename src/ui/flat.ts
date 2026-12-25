import { toBox, type Box, type ItemType, type Placement, type SpacePreset } from '@/engine'

/** A box as drawn on paper: x runs from the front to the door, y runs down the page. Millimetres. */
export interface FlatBox { p: Placement; item: ItemType; step: number; x: number; y: number; w: number; h: number }

/**
 * The same boxes from above and from the left side, each list ordered so that the nearest box is drawn last.
 * Both have the front on the left, like the 3D view, so the left wall is at the bottom of the view from above.
 */
export function flatViews(space: SpacePreset, placements: Placement[], items: Map<string, ItemType>, order: string[], visibleCount: number) {
  const step = new Map(order.map((id, i) => [id, i + 1]))
  const shown: { p: Placement; item: ItemType; step: number; b: Box }[] = placements.flatMap((p) => {
    const item = items.get(p.sku)
    const n = step.get(p.id) ?? 0
    return item && n <= visibleCount ? [{ p, item, step: n, b: toBox(p, item) }] : []
  })
  const above: FlatBox[] = shown
    .toSorted((a, c) => a.b.z + a.b.dz - (c.b.z + c.b.dz))
    .map(({ b, ...rest }) => ({ ...rest, x: b.x, y: space.width - b.y - b.dy, w: b.dx, h: b.dy }))
  const side: FlatBox[] = shown
    .toSorted((a, c) => c.b.y - a.b.y)
    .map(({ b, ...rest }) => ({ ...rest, x: b.x, y: space.height - b.z - b.dz, w: b.dx, h: b.dz }))
  return { above, side }
}
