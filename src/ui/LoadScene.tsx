import { useMemo, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { Edges, Grid, Html, OrbitControls } from '@react-three/drei'
import { orientedDims, type ItemType, type Placement, type SpacePreset } from '@/engine'
import { categoryOf, COLOURS } from './colours'
import { S, toScene } from './scene'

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
  /** The box to load now, shown green. Without it, the latest box of a part-load is green. */
  highlightId?: string | null
  centreOfGravity: { x: number; y: number; z: number } | null
}

/**
 * 3D view of a space and its placements. Engine axes map to three.js as:
 * engine x (length) -> x, engine y (width) -> z reversed, engine z (height) -> y (up). See toScene.
 * The front wall (cab) is at engine x = 0, on the left of the default camera view.
 */
export function LoadScene(props: LoadSceneProps) {
  const { space, placements, catalog, order, visibleCount, loadOnTop, showNumbers, highlightId, centreOfGravity } = props
  const items = useMemo(() => new Map(catalog.map((i) => [i.sku, i])), [catalog])
  const step = useMemo(() => new Map(order.map((id, i) => [id, i + 1])), [order])
  const [hovered, setHovered] = useState<string | null>(null)
  // drei <Html> loses its content if it mounts before the canvas has connected its events
  // (its root is recreated when the DOM target changes). Mount HTML labels only once ready.
  const [ready, setReady] = useState(false)

  const L = space.length * S
  const W = space.width * S
  const H = space.height * S
  const span = Math.max(L, W, H)

  return (
    <Canvas camera={{ position: [L * 0.9, span * 1.0, W * 2.4 + span * 0.4], fov: 45 }} onPointerMissed={() => setHovered(null)} onCreated={() => setReady(true)}>
      <ambientLight intensity={0.6} />
      <directionalLight position={[5, 10, 5]} intensity={1} />
      <group position={[-L / 2, 0, -W / 2]}>
        {/* The space outline */}
        <mesh position={[L / 2, H / 2, W / 2]} raycast={() => null}>
          <boxGeometry args={[L, H, W]} />
          <meshBasicMaterial transparent opacity={0.04} color="#94a3b8" depthWrite={false} />
          <Edges color="#64748b" />
        </mesh>
        {/* Front (cab) wall, shaded */}
        <mesh position={[0, H / 2, W / 2]} rotation={[0, Math.PI / 2, 0]} raycast={() => null}>
          <planeGeometry args={[W, H]} />
          <meshBasicMaterial transparent opacity={0.12} color="#475569" side={2} depthWrite={false} />
        </mesh>
        {placements.map((p) => {
          const item = items.get(p.sku)
          const n = step.get(p.id) ?? 0
          if (!item || n > visibleCount) return null
          const d = orientedDims(item, p.orientation)
          const isHover = hovered === p.id
          const isLatest = highlightId === undefined ? n === visibleCount && visibleCount < placements.length : p.id === highlightId
          const pos = toScene(space, { x: p.x + d.dx / 2, y: p.y + d.dy / 2, z: p.z + d.dz / 2 })
          return (
            <mesh
              key={p.id}
              position={pos}
              onPointerOver={(e) => { e.stopPropagation(); setHovered(p.id) }}
              onPointerOut={() => setHovered((h) => (h === p.id ? null : h))}
            >
              <boxGeometry args={[d.dx * S, d.dz * S, d.dy * S]} />
              <meshStandardMaterial color={isHover || isLatest ? COLOURS.highlight : COLOURS[categoryOf(item)]} />
              <Edges color="#0f172a" />
              {ready && showNumbers && (
                <Html position={[0, (d.dz * S) / 2, 0]} center className="pointer-events-none select-none rounded bg-white/85 px-1 text-[10px] font-medium text-slate-900">
                  {n}
                </Html>
              )}
              {ready && isHover && (
                <Html position={[0, (d.dz * S) / 2 + 0.05, 0]} center className="pointer-events-none z-10">
                  <div className="w-56 rounded-md border bg-white p-2 text-[11px] leading-snug text-slate-900 shadow">
                    <div className="font-medium">{item.name}</div>
                    <div className="text-slate-500">{p.id} · step {n}</div>
                    <div>
                      {item.weight} kg · {d.dx} × {d.dy} × {d.dz} mm
                    </div>
                    <div>
                      Load on top {(loadOnTop[p.id] ?? 0).toFixed(1)} kg of {item.crushLimit} kg limit
                    </div>
                    {item.fragile && <div className="text-amber-600">Fragile</div>}
                    {item.estimated && <div className="text-amber-600">Size or weight estimated</div>}
                  </div>
                </Html>
              )}
            </mesh>
          )
        })}

        {/* Labels for the front and the door end */}
        {ready && (<>
        <Html position={[L, H + 0.05, W / 2]} center className="pointer-events-none select-none whitespace-nowrap text-[11px] text-slate-500">
          {space.kind === 'pallet' ? 'Front' : 'Door / tailgate'}
        </Html>
        <Html position={[0, H + 0.05, W / 2]} center className="pointer-events-none select-none whitespace-nowrap text-[11px] text-slate-500">
          {space.kind === 'vehicle' ? 'Front (cab)' : 'Back'}
        </Html>
        {(['Left', 'Right'] as const).map((side) => (
          <Html key={side} position={toScene(space, { x: space.length / 2, y: side === 'Left' ? 0 : space.width, z: space.height + 50 })} center className="pointer-events-none select-none whitespace-nowrap text-[11px] text-slate-500">
            {side}
          </Html>
        ))}
        </>)}

        {/* Centre of gravity: a small sphere on the floor plus a dashed line up to its height */}
        {centreOfGravity && visibleCount >= placements.length && (
          <group position={toScene(space, { ...centreOfGravity, z: 0 })}>
            {/* Drawn on top of the boxes (no depth test) so it is visible inside the load */}
            <mesh position={[0, centreOfGravity.z * S, 0]} raycast={() => null} renderOrder={10}>
              <sphereGeometry args={[span * 0.012, 16, 16]} />
              <meshBasicMaterial color="#111827" depthTest={false} />
            </mesh>
            <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null} renderOrder={10}>
              <ringGeometry args={[span * 0.015, span * 0.022, 32]} />
              <meshBasicMaterial color="#111827" depthTest={false} side={2} />
            </mesh>
          </group>
        )}
      </group>
      <Grid args={[40, 40]} cellSize={0.5} sectionSize={1} fadeDistance={40} position={[0, -0.001, 0]} />
      <OrbitControls makeDefault target={[0, H / 3, 0]} />
    </Canvas>
  )
}
