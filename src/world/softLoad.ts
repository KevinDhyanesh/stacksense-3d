import { BoxGeometry, EdgesGeometry, Matrix4 } from 'three'
import { orientedDims, type ItemType, type Placement, type SpacePreset } from '@/engine'
import { categoryOf, COLOURS } from '@/ui/colours'
import { S, toScene } from '@/ui/scene'
import { LOOK } from './look'
import { mergeModel, type SpaceModel } from './models'
import { ink, solid, type Ink, type Solid } from './soft'

const CUBE = new BoxGeometry(1, 1, 1)
const EDGES = new EdgesGeometry(CUBE)

/** The vehicle, container or pallet for the renderer without WebGL. `clear` is the side that must not hide the load. */
export function softModel(space: SpacePreset, model: SpaceModel, span: number, clear?: 'sideNear' | 'sideFar'): { solids: Solid[]; inks: Ink[] } {
  const place = middle(space)
  const { faces, lines } = mergeModel(model)
  return {
    solids: faces.map(({ finish, geometry }) => solid(geometry, place, LOOK[finish], span, { inside: finish === 'wall', opacity: finish === clear ? 0.16 : 1 })),
    inks: [ink(lines, place, '#cdb4ff', 0.5)],
  }
}

/** The boxes, with the ids 1, 2, 3... in the order of `placements`. */
export function softBoxes(space: SpacePreset, placements: Placement[], items: Map<string, ItemType>, lit: string | null, span: number): { solids: Solid[]; inks: Ink[] } {
  const solids: Solid[] = [], inks: Ink[] = []
  placements.forEach((p, i) => {
    const d = orientedDims(items.get(p.sku)!, p.orientation)
    const at = toScene(space, { x: p.x + d.dx / 2, y: p.y + d.dy / 2, z: p.z + d.dz / 2 })
    const place = middle(space).multiply(new Matrix4().makeTranslation(...at)).multiply(new Matrix4().makeScale(d.dx * S, d.dz * S, d.dy * S))
    const now = p.id === lit
    const colour = now ? COLOURS.highlight : COLOURS[categoryOf(items.get(p.sku)!)]
    solids.push(solid(CUBE, place, { color: colour, emissive: colour, glow: now ? 0.28 : 0.12 }, span, { id: i + 1 }))
    inks.push(ink(EDGES, place, now ? '#ffffff' : '#160a33', 1, now))
  })
  return { solids, inks }
}

/** The loading space stands in the middle of the world. */
export const middle = (space: SpacePreset) => new Matrix4().makeTranslation((-space.length * S) / 2, 0, (-space.width * S) / 2)
