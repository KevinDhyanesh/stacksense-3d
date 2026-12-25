import { Vector3 } from 'three'
import { getPreset, loadingSequence, pack } from '@/engine'
import { SAMPLE_LOAD } from '@/engine/sample'

export const SPACE = getPreset('tata-ace')

/** A real plan of the sample bill, made once by the same engine the app uses. */
export const PLAN = (() => {
  const items = SAMPLE_LOAD.map((l) => l.item)
  const { placements } = pack(SAMPLE_LOAD, SPACE)
  return { placements, items: new Map(items.map((i) => [i.sku, i])), order: loadingSequence(placements, items, SPACE).order }
})()

/** Where the camera stands: beside the truck at the start, nearer to the cab for signing in. */
export const VIEWS = {
  start: { from: new Vector3(3.7, 2.1, 5.3), at: new Vector3(-0.55, 0.3, 0) },
  signin: { from: new Vector3(-5.6, 1.0, 4.7), at: new Vector3(-0.75, 0.45, 0) },
}
