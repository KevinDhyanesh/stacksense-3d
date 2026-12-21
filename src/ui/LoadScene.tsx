import { Canvas } from '@react-three/fiber'
import { Edges, Grid, OrbitControls } from '@react-three/drei'
import { orientedDims, type ItemType, type Placement, type SpacePreset } from '@/engine'

/** Metres per engine millimetre. The scene works in metres so the camera and grid stay sane. */
const S = 0.001

function colourFor(item: ItemType, heaviest: number) {
  if (item.fragile) return '#f59e0b' // amber: fragile
  if (item.weight >= heaviest * 0.75) return '#dc2626' // red: heavy
  return '#3b82f6' // blue: normal
}

/**
 * 3D view of a space and its placements. Engine axes map to three.js as:
 * engine x (length) -> x, engine y (width) -> z, engine z (height) -> y (up).
 */
export function LoadScene({ space, placements, catalog }: { space: SpacePreset; placements: Placement[]; catalog: ItemType[] }) {
  const items = new Map(catalog.map((i) => [i.sku, i]))
  const heaviest = Math.max(1, ...catalog.map((i) => i.weight))
  const L = space.length * S
  const W = space.width * S
  const H = space.height * S
  const span = Math.max(L, W, H)

  return (
    <Canvas camera={{ position: [L * 1.3, span * 1.1, W * 2.2], fov: 45 }}>
      <ambientLight intensity={0.6} />
      <directionalLight position={[5, 10, 5]} intensity={1} />
      <group position={[-L / 2, 0, -W / 2]}>
        {/* The space outline */}
        <mesh position={[L / 2, H / 2, W / 2]}>
          <boxGeometry args={[L, H, W]} />
          <meshBasicMaterial transparent opacity={0.04} color="#94a3b8" />
          <Edges color="#64748b" />
        </mesh>
        {placements.map((p) => {
          const item = items.get(p.sku)
          if (!item) return null
          const d = orientedDims(item, p.orientation)
          return (
            <mesh key={p.id} position={[(p.x + d.dx / 2) * S, (p.z + d.dz / 2) * S, (p.y + d.dy / 2) * S]}>
              <boxGeometry args={[d.dx * S, d.dz * S, d.dy * S]} />
              <meshStandardMaterial color={colourFor(item, heaviest)} />
              <Edges color="#0f172a" />
            </mesh>
          )
        })}
      </group>
      <Grid args={[20, 20]} cellSize={0.5} sectionSize={1} fadeDistance={30} position={[0, -0.001, 0]} />
      <OrbitControls makeDefault target={[0, H / 3, 0]} />
    </Canvas>
  )
}
