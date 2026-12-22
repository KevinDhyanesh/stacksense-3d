import { DEFAULT_VALIDATION_OPTIONS, footprintOverlap, toBox, type ItemType, type SpacePreset } from '@/engine'
import { HEAVY_KG } from '@/ui/colours'
import type { LoadingSession } from './session'

/** One loading step in words a loader can follow without the 3D view. */
export interface StepText {
  step: number
  name: string
  size: string
  weight: string
  /** What it stands on. */
  rest: string
  /** Distance from the front of the space. */
  front: string
  /** Distance from the nearer side, left and right as seen facing the front. */
  side: string
  /** Its three sizes as it stands, so there is no doubt which side goes where. */
  turn: string
  cautions: string[]
}

const EDGE = { vehicle: 'cab wall', container: 'end wall', pallet: 'back edge' }
const cm = (mm: number) => Math.round(mm / 10)

export function describeStep(plan: Pick<LoadingSession, 'placements' | 'order' | 'liftOver'>, catalog: ItemType[], space: SpacePreset, id: string): StepText {
  const itemOf = (sku: string) => catalog.find((i) => i.sku === sku)!
  const p = plan.placements.find((q) => q.id === id)!
  const item = itemOf(p.sku)
  const box = toBox(p, item)
  const eps = DEFAULT_VALIDATION_OPTIONS.epsilon

  const under = plan.placements
    .filter((q) => {
      const b = toBox(q, itemOf(q.sku))
      return q.id !== id && box.z > eps && Math.abs(b.z + b.dz - box.z) <= eps && footprintOverlap(box, b) > 0
    })
    .map((q) => ({ step: plan.order.indexOf(q.id) + 1, name: itemOf(q.sku).name }))
    .sort((a, b) => a.step - b.step)
    .map((q) => `step ${q.step} (${q.name})`)

  const from = (gap: number, edge: string) => (cm(gap) > 0 ? `${cm(gap)} cm from the ${edge}` : `${space.kind === 'pallet' ? 'At' : 'Against'} the ${edge}`)
  const right = space.width - box.y - box.dy
  const sideEdge = space.kind === 'pallet' ? 'edge' : 'wall'

  const cautions: string[] = []
  if (plan.liftOver.includes(id)) cautions.push('An earlier box is in the way. Lift this one over it.')
  if (item.fragile) cautions.push('Fragile. Only fragile boxes may go on top.')
  if (item.weight >= HEAVY_KG) cautions.push(`Heavy, ${item.weight} kg. Get help to lift it.`)
  if (!p.orientation.endsWith('H')) cautions.push(p.orientation.endsWith('L') ? 'Stand it on its end.' : 'Lay it on its side.')
  else if (item.allowedOrientations.every((o) => o.endsWith('H'))) cautions.push('Keep it upright.')
  if (item.estimated) cautions.push('The size or weight is an estimate. Check that it fits.')

  return {
    step: plan.order.indexOf(id) + 1,
    name: item.name,
    size: `${cm(item.length)} × ${cm(item.width)} × ${cm(item.height)} cm`,
    weight: `${item.weight} kg`,
    rest: under.length > 0 ? `On top of ${new Intl.ListFormat('en-GB').format(under)}` : 'On the floor',
    front: from(box.x, EDGE[space.kind]),
    side: right < box.y ? from(right, `right ${sideEdge}`) : from(box.y, `left ${sideEdge}`),
    turn: box.dx === box.dy ? `Either way round, ${cm(box.dz)} cm high` : `${cm(box.dx)} cm front to back, ${cm(box.dy)} cm across, ${cm(box.dz)} cm high`,
    cautions,
  }
}
