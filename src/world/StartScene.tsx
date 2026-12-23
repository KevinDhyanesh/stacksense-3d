import { Canvas, useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { PerspectiveCamera, Vector3 } from 'three'
import { getPreset, loadingSequence, pack } from '@/engine'
import { SAMPLE_LOAD } from '@/engine/sample'
import { S } from '@/ui/scene'
import { Blueprint, BlueprintLights } from './Blueprint'
import { Boxes } from './Boxes'
import { ModelView } from './ModelView'
import { buildModel } from './models'
import { follow, useReducedMotion } from './motion'

const SPACE = getPreset('tata-ace')
const DRAW_S = 1.3
const BOXES_AT = 0.9
const BOX_GAP = 0.035

/** A real plan of the sample bill, made once by the same engine the app uses. */
const PLAN = (() => {
  const items = SAMPLE_LOAD.map((l) => l.item)
  const { placements } = pack(SAMPLE_LOAD, SPACE)
  return { placements, items: new Map(items.map((i) => [i.sku, i])), order: loadingSequence(placements, items, SPACE).order }
})()

/** Where the camera stands: beside the truck at the start, nearer to the cab for signing in. */
const VIEWS = {
  start: { from: new Vector3(3.7, 2.1, 5.3), at: new Vector3(-0.55, 0.3, 0) },
  signin: { from: new Vector3(-5.6, 1.0, 4.7), at: new Vector3(-0.75, 0.45, 0) },
}

export function StartScene({ view }: { view: keyof typeof VIEWS }) {
  const model = useMemo(() => buildModel(SPACE), [])
  const L = SPACE.length * S
  const W = SPACE.width * S
  return (
    <Canvas dpr={[1, 1.75]} camera={{ fov: 38, near: 0.05, far: 120, position: [6.5, 3.2, 8] }} aria-hidden>
      <BlueprintLights span={2.6} />
      <Blueprint ground={-model.ground} ceiling={3.3} fade={24} keep={[-L / 2 - model.front, L / 2, W / 2]} spread={2.4} />
      <group position={[-L / 2, 0, -W / 2]}>
        <ModelView model={model} seconds={DRAW_S} delay={0.1} />
        <Boxes space={SPACE} placements={PLAN.placements} items={PLAN.items} order={PLAN.order} visibleCount={PLAN.order.length} highlightId={null} delay={BOXES_AT} gap={BOX_GAP} />
      </group>
      <Drift view={view} />
    </Canvas>
  )
}

/** Leans the camera with the cursor and glides between the two views. */
function Drift({ view }: { view: keyof typeof VIEWS }) {
  const still = useReducedMotion()
  const at = useRef(new Vector3(-0.4, 0.4, 0))
  const base = useRef<Vector3 | null>(null)
  const lean = useRef({ x: 0, y: 0 })
  const shift = useRef<number | null>(null)

  useFrame(({ camera, clock, pointer, size }, delta) => {
    if (!(camera instanceof PerspectiveCamera)) return
    const goal = VIEWS[view]
    const wide = size.width / size.height
    const far = Math.max(1, 1.25 / wide)
    base.current ??= camera.position.clone()
    const rate = still ? 1000 : 1.7
    for (const axis of ['x', 'y', 'z'] as const) {
      base.current[axis] = follow(base.current[axis], goal.at[axis] + (goal.from[axis] - goal.at[axis]) * far, rate, delta)
      at.current[axis] = follow(at.current[axis], goal.at[axis], rate, delta)
    }
    if (!still) {
      lean.current.x = follow(lean.current.x, pointer.x, 2.5, delta)
      lean.current.y = follow(lean.current.y, pointer.y, 2.5, delta)
    }
    const turn = lean.current.x * 0.16 + (still ? 0 : Math.sin(clock.elapsedTime * 0.18) * 0.09)
    camera.position.copy(base.current).sub(at.current).applyAxisAngle(UP, turn).add(at.current)
    camera.position.y += lean.current.y * -0.35
    camera.lookAt(at.current)
    // The words stand on the left on a wide screen and at the bottom on a phone, so the truck moves out of their way.
    const side = wide > 1 ? -0.22 : 0
    shift.current = follow(shift.current ?? side, side, 3, delta)
    camera.setViewOffset(size.width, size.height, size.width * shift.current, wide > 1 ? 0 : size.height * 0.2, size.width, size.height)
  })
  return null
}
const UP = new Vector3(0, 1, 0)
