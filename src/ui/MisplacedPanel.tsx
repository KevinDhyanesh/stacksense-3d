import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { NumberInput } from './NumberInput'
import { changedPlaces, orientedDims, replanMisplaced, replanMisplacedFull, skuOf, uniqueOrientations, whereItStands, type Orientation, type Placement, type SpacePreset } from '@/engine'
import { applyMisplaced, partLoad, type LoadingSession } from '@/loading/session'
import { PlanChanges } from './PlanChanges'

const FRONT = { vehicle: 'cab wall', container: 'end wall', pallet: 'back edge' }
const cm = (mm: number) => Math.round(mm / 10)
const mm = (text: string) => (text.trim() === '' ? NaN : Number(text) * 10)
const field = 'h-10 rounded-md border border-input bg-background px-2'

interface MisplacedPanelProps {
  id: string
  session: LoadingSession
  space: SpacePreset
  onPreview: (at: Placement | null) => void
  /** `moved` is how many other boxes got a new place. */
  onAccept: (next: LoadingSession, moved: number) => void
  onCancel: () => void
}

/** Asks where a box really is, shows it in 3D, and plans the rest around it. */
export function MisplacedPanel({ id, session, space, onPreview, onAccept, onCancel }: MisplacedPanelProps) {
  const planned = session.placements.find((p) => p.id === id)!
  const item = session.lines.find((l) => l.item.sku === skuOf(id))!.item
  const ways = uniqueOrientations(item)
  const size = (o: Orientation) => orientedDims(item, o)
  const right = space.width - planned.y - size(planned.orientation).dy

  // Starts from the planned place, so only what is different has to be changed.
  const [front, setFront] = useState(String(cm(planned.x)))
  const [wall, setWall] = useState<'left' | 'right'>(right < planned.y ? 'right' : 'left')
  const [side, setSide] = useState(String(cm(Math.min(planned.y, right))))
  const [on, setOn] = useState<'floor' | 'boxes'>(planned.z > 0 ? 'boxes' : 'floor')
  const [way, setWay] = useState<Orientation>(ways.find((o) => sameSize(size(o), size(planned.orientation))) ?? planned.orientation)

  const found = useMemo(() => findPlace(session, space, id, { front, side, wall, on, way }), [session, space, id, front, side, wall, on, way])
  const placement = 'placement' in found ? found.placement : null
  useEffect(() => {
    onPreview(placement)
    return () => onPreview(null)
  }, [placement, onPreview])

  return (
    <section className="space-y-3 rounded-lg border-2 border-warning p-3 text-sm" aria-label="Box somewhere else">
      <h3 className="font-semibold">Where is it now?</h3>
      <label className="flex items-center justify-between gap-2">
        From the {FRONT[space.kind]} (cm)
        <NumberInput inputMode="numeric" value={front} onValue={setFront} className="h-10 w-20 rounded-md" />
      </label>
      <div className="flex items-center justify-between gap-2">
        <label>
          From the{' '}
          <select aria-label="Side to measure from" value={wall} onChange={(e) => setWall(e.target.value as 'left' | 'right')} className={field}>
            <option value="left">left</option>
            <option value="right">right</option>
          </select>{' '}
          {space.kind === 'pallet' ? 'edge' : 'wall'} (cm)
        </label>
        <NumberInput aria-label="Distance from that side in cm" inputMode="numeric" value={side} onValue={setSide} className="h-10 w-20 rounded-md" />
      </div>
      <label className="flex items-center justify-between gap-2">
        It stands on
        <select value={on} onChange={(e) => setOn(e.target.value as 'floor' | 'boxes')} className={field}>
          <option value="floor">the floor</option>
          <option value="boxes">other boxes</option>
        </select>
      </label>
      {ways.length > 1 && (
        <label className="block">
          It is turned
          <select value={way} onChange={(e) => setWay(e.target.value as Orientation)} className={`mt-1 w-full ${field}`}>
            {ways.map((o) => <option key={o} value={o}>{cm(size(o).dx)} cm front to back, {cm(size(o).dy)} across, {cm(size(o).dz)} high</option>)}
          </select>
        </label>
      )}

      {'problem' in found && <p className="text-danger" role="alert">{found.problem}</p>}
      {'asPlanned' in found && <p className="text-muted-foreground">This is the planned place. Change the numbers to where the box really is.</p>}
      {'plan' in found && <PlanChanges session={session} plan={found.plan} full={found.full} />}

      <Button className="h-11 w-full" disabled={!('plan' in found)} onClick={() => 'plan' in found && onAccept(applyMisplaced(session, found.plan), found.plan.changed.length)}>Lock it here, next box</Button>
      <Button className="h-11 w-full" variant="outline" onClick={onCancel}>Cancel</Button>
    </section>
  )
}

const sameSize = (a: ReturnType<typeof orientedDims>, b: ReturnType<typeof orientedDims>) => a.dx === b.dx && a.dy === b.dy && a.dz === b.dz

interface Answers { front: string; side: string; wall: 'left' | 'right'; on: 'floor' | 'boxes'; way: Orientation }

/** Where the answers put the box, and the plan around it. Or why it cannot be there. */
function findPlace(session: LoadingSession, space: SpacePreset, id: string, { front, side, wall, on, way }: Answers) {
  const load = partLoad(session, space)
  const planned = session.placements.find((p) => p.id === id)!
  const item = load.items.find((i) => i.sku === planned.sku)!
  const dims = orientedDims(item, way)
  // The form shows whole centimetres. A distance left as it was means the exact planned one.
  const measured = (text: string, exact: number) => (text === String(cm(exact)) ? exact : mm(text))
  const right = space.width - planned.y - orientedDims(item, planned.orientation).dy
  const x = measured(front, planned.x)
  const y = wall === 'left' ? measured(side, planned.y) : space.width - measured(side, right) - dims.dy
  const place = whereItStands(load, id, { x, y, on, orientation: way })
  if ('problem' in place) return place
  const asPlanned = sameSize(dims, orientedDims(item, planned.orientation)) && changedPlaces([{ ...planned, orientation: way }], [place.placement]).length === 0
  if (asPlanned) return { ...place, asPlanned }
  return { ...place, plan: replanMisplaced(load, place.placement), full: replanMisplacedFull(load, place.placement) }
}
