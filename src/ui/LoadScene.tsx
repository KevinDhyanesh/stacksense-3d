import { Edges, Html, OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Vector3, type EventDispatcher, type PerspectiveCamera } from 'three'
import { orientedDims, type ItemType, type Placement, type SpacePreset } from '@/engine'
import { Blueprint, BlueprintLights } from '@/world/Blueprint'
import { Boxes } from '@/world/Boxes'
import { ModelView } from '@/world/ModelView'
import { buildModel, type SpaceModel } from '@/world/models'
import { easeInOut, useReducedMotion } from '@/world/motion'
import { S, toScene } from './scene'
import type { Covered } from './useCovered'

export interface LoadSceneProps {
  space: SpacePreset
  placements: Placement[]
  catalog: ItemType[]
  /** Loading order (placement ids). Used for step numbers and the step slider. */
  order: string[]
  /** Show only the first `visibleCount` boxes in loading order. */
  visibleCount: number
  /** Weight resting on each box, from the validator. */
  loadOnTop: Record<string, number>
  showNumbers: boolean
  /** The box to load now. Without it, the latest box of a part-load is lit. */
  highlightId?: string | null
  centreOfGravity: { x: number; y: number; z: number } | null
  /** How much of each side of the view lies under the menu and the top bar, in pixels. */
  covered: Covered
}

const LABEL = 'scene-text pointer-events-none select-none whitespace-nowrap text-xs'

/**
 * 3D view of a space and its placements. Engine axes map to three.js as:
 * engine x (length) -> x, engine y (width) -> z reversed, engine z (height) -> y (up). See toScene.
 * The front wall (cab) is at engine x = 0, on the left of the default camera view.
 */
export function LoadScene(props: LoadSceneProps) {
  const { space, placements, catalog, order, visibleCount, loadOnTop, showNumbers, highlightId, centreOfGravity, covered } = props
  const items = useMemo(() => new Map(catalog.map((i) => [i.sku, i])), [catalog])
  const model = useMemo(() => buildModel(space), [space])
  // drei <Html> loses its content if it mounts before the canvas has connected its events
  // (its root is recreated when the DOM target changes). Mount HTML labels only once ready.
  const [ready, setReady] = useState(false)

  const L = space.length * S
  const W = space.width * S
  const H = space.height * S
  const span = Math.max(L, W, H)

  const about = (p: Placement, step: number) => {
    const item = items.get(p.sku)!
    const d = orientedDims(item, p.orientation)
    return (
      <div className="w-60 rounded-md bg-popover/95 p-3 text-xs leading-snug text-popover-foreground">
        <div className="text-sm font-semibold">{item.name}</div>
        <div className="text-muted-foreground">Step {step}, {p.id}</div>
        <div>{item.weight} kg, {d.dx} × {d.dy} × {d.dz} mm</div>
        <div>Load on top {(loadOnTop[p.id] ?? 0).toFixed(1)} kg of {item.crushLimit} kg limit</div>
        {item.fragile && <div className="text-warning">Fragile</div>}
        {item.estimated && <div className="text-warning">Size or weight estimated</div>}
      </div>
    )
  }

  return (
    <Canvas dpr={[1, 1.75]} camera={{ fov: 42, near: 0.05, far: 200, position: [L, span, span * 2] }} onCreated={() => setReady(true)}>
      <BlueprintLights span={span} />
      <Blueprint ground={-model.ground} ceiling={span * 1.6 + 2.5} fade={Math.max(16, span * 3.2)} keep={[-L / 2 - model.front, L / 2, W / 2]} />
      <group position={[-L / 2, 0, -W / 2]}>
        <ModelView key={space.id} model={model} seeThrough={W} />
        {/* The loading space itself. On open decks its top is the height limit. */}
        <mesh position={[L / 2, H / 2, W / 2]} raycast={() => null}>
          <boxGeometry args={[L, H, W]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          <Edges color="#4fe3f5" transparent opacity={0.32} />
        </mesh>
        <Boxes
          key={`boxes-${space.id}`}
          space={space}
          placements={placements}
          items={items}
          order={order}
          visibleCount={visibleCount}
          highlightId={highlightId}
          showNumbers={ready && showNumbers}
          about={ready ? about : undefined}
          delay={0.5}
        />

        {/* Labels for the front, the door end and the sides */}
        {ready && (<>
          <Html position={[L, H + 0.1, W / 2]} center zIndexRange={[10, 0]} className={LABEL}>{space.kind === 'pallet' ? 'Front' : 'Door / tailgate'}</Html>
          <Html position={[0, H + 0.1, W / 2]} center zIndexRange={[10, 0]} className={LABEL}>{space.kind === 'vehicle' ? 'Front (cab)' : 'Back'}</Html>
          {(['Left', 'Right'] as const).map((side) => (
            <Html key={side} position={toScene(space, { x: space.length / 2, y: side === 'Left' ? 0 : space.width, z: space.height + 100 })} center zIndexRange={[10, 0]} className={LABEL}>{side}</Html>
          ))}
        </>)}

        {/* Centre of gravity: a small sphere at its height, and a ring on the floor below it */}
        {centreOfGravity && visibleCount >= placements.length && (
          <group position={toScene(space, { ...centreOfGravity, z: 0 })}>
            {/* Drawn on top of the boxes (no depth test) so it is visible inside the load */}
            <mesh position={[0, centreOfGravity.z * S, 0]} raycast={() => null} renderOrder={10}>
              <sphereGeometry args={[span * 0.012, 16, 16]} />
              <meshBasicMaterial color="#ffffff" depthTest={false} transparent />
            </mesh>
            <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null} renderOrder={10}>
              <ringGeometry args={[span * 0.015, span * 0.022, 32]} />
              <meshBasicMaterial color="#ffffff" depthTest={false} transparent side={2} />
            </mesh>
          </group>
        )}
      </group>
      <OrbitControls makeDefault enableDamping dampingFactor={0.12} maxPolarAngle={Math.PI * 0.495} minDistance={span * 0.4} />
      <CameraMove id={space.id} L={L} W={W} H={H} model={model} covered={covered} />
    </Canvas>
  )
}

type Controls = EventDispatcher<{ start: object }> & { target: Vector3; maxDistance: number; update: () => void }

const MOVE_S = 1.1
/** How far out the person can zoom, against the view that shows the whole space. */
const ZOOM_OUT = 1.3

/** Moves the camera to a view of the whole space when another one is chosen. The person can take over at any time. */
function CameraMove({ id, L, W, H, model, covered }: { id: string; L: number; W: number; H: number; model: SpaceModel; covered: Covered }) {
  const still = useReducedMotion()
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls) as Controls | null
  const size = useThree((s) => s.size)
  const { left, right, top, bottom } = covered
  const openHeight = Math.max(1, size.height - top - bottom)
  /** How much further back the camera stands, so the space fits the open part of the view. */
  const back = (size.height / openHeight) * Math.max(1, 1.35 / (Math.max(1, size.width - left - right) / openHeight))
  // The middle of the picture goes to the middle of the open part, not of the window.
  useLayoutEffect(() => {
    const lens = camera as PerspectiveCamera
    lens.setViewOffset(size.width, size.height, (right - left) / 2, (bottom - top) / 2, size.width, size.height)
    return () => lens.clearViewOffset()
  }, [camera, size, left, right, top, bottom])
  const move = useRef<{ from: Vector3; aim: Vector3; t: number } | null>(null)
  // Only read when a move starts: resizing the window must not take the view away from the person.
  const shape = useRef(back)
  useEffect(() => { shape.current = back }, [back])

  const goal = useMemo(() => {
    const long = L + model.front + model.behind
    return { long, target: new Vector3((model.behind - model.front) * 0.42, H * 0.3 - model.ground * 0.25, 0) }
  }, [L, H, model])

  useEffect(() => {
    if (!controls) return
    move.current = { from: camera.position.clone(), aim: controls.target.clone(), t: 0 }
    const stop = () => { move.current = null }
    controls.addEventListener('start', stop)
    return () => controls.removeEventListener('start', stop)
  }, [id, controls, camera])

  useFrame((state, delta) => {
    const m = move.current
    const controls = state.controls as Controls | null
    if (!controls) return
    const wholeView = (back: number) => Math.max(goal.long, H * 2.05, W * 1.6) * 1.28 * 1.05 * back
    // No limit during a move, or coming from a bigger space would start with a jump.
    controls.maxDistance = m ? Infinity : wholeView(back) * ZOOM_OUT
    if (!m) return
    m.t = still ? 1 : Math.min(1, m.t + delta / MOVE_S)
    const to = new Vector3(0.52, 0.5, 1).normalize().multiplyScalar(wholeView(shape.current)).add(goal.target)
    const k = easeInOut(m.t)
    camera.position.lerpVectors(m.from, to, k)
    controls.target.lerpVectors(m.aim, goal.target, k)
    controls.update()
    if (m.t === 1) move.current = null
  })
  return null
}
