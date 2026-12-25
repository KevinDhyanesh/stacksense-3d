import { orientedDims, type ItemType, type Placement } from '@/engine'

/** What the 3D view says about the box under the cursor. */
export function BoxCard({ p, item, step, onTop }: { p: Placement; item: ItemType; step: number; onTop: number }) {
  const d = orientedDims(item, p.orientation)
  return (
    <div className="w-60 rounded-md bg-popover/95 p-3 text-xs leading-snug text-popover-foreground">
      <div className="text-sm font-semibold">{item.name}</div>
      <div className="text-muted-foreground">Step {step}, {p.id}</div>
      <div>{item.weight} kg, {d.dx} × {d.dy} × {d.dz} mm</div>
      <div>Load on top {onTop.toFixed(1)} kg of {item.crushLimit} kg limit</div>
      {item.fragile && <div className="text-warning">Fragile</div>}
      {item.estimated && <div className="text-warning">Size or weight estimated</div>}
    </div>
  )
}
