import { useCallback, useMemo } from 'react'
import { Vector3, type PerspectiveCamera } from 'three'
import { S } from '@/ui/scene'
import { buildModel } from './models'
import { SoftCanvas } from './SoftCanvas'
import { softBoxes, softModel } from './softLoad'
import { PLAN, SPACE, VIEWS } from './startPlan'

/** StartScene for a browser without WebGL: the same truck and views, standing still. */
export function SoftStart({ view }: { view: keyof typeof VIEWS }) {
  const model = useMemo(() => buildModel(SPACE), [])
  const [solids, inks] = useMemo(() => {
    const parts = [softModel(SPACE, model, 2.6), softBoxes(SPACE, PLAN.placements, PLAN.items, null, 2.6)]
    return [parts.flatMap((p) => p.solids), parts.flatMap((p) => p.inks)]
  }, [model])
  const aim = useCallback((camera: PerspectiveCamera, { width, height }: { width: number; height: number }) => {
    const wide = width / height
    const { from, at } = VIEWS[view]
    camera.position.copy(new Vector3().subVectors(from, at).multiplyScalar(Math.max(1, 1.25 / wide)).add(at))
    camera.lookAt(at)
    camera.aspect = wide
    camera.setViewOffset(width, height, wide > 1 ? width * -0.22 : 0, wide > 1 ? 0 : height * 0.2, width, height)
  }, [view])
  const L = SPACE.length * S
  return <SoftCanvas fov={38} solids={solids} inks={inks} ground={-model.ground} keep={[-L / 2 - model.front, L / 2, (SPACE.width * S) / 2]} fade={24} aim={aim} />
}
