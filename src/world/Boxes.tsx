import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { BoxGeometry, EdgesGeometry, type Group } from 'three'
import { orientedDims, type ItemType, type Placement, type SpacePreset } from '@/engine'
import { categoryOf, COLOURS } from '@/ui/colours'
import { S, toScene } from '@/ui/scene'
import { follow, useReducedMotion } from './motion'

const CUBE = new BoxGeometry(1, 1, 1)
const CUBE_EDGES = new EdgesGeometry(CUBE)

interface BoxesProps {
  space: SpacePreset
  placements: Placement[]
  items: Map<string, ItemType>
  /** Loading order (placement ids). */
  order: string[]
  visibleCount: number
  /** The box to load now. Without it, the latest box of a part-load is lit. */
  highlightId?: string | null
  showNumbers?: boolean
  /** What to say about a box while the cursor is on it. */
  about?: (p: Placement, step: number) => ReactNode
  /** Seconds before the first box comes in, and between boxes. */
  delay?: number
  gap?: number
}

/** The boxes. Each one slides in through the door to its place, and glides over when its place changes. */
export function Boxes({ space, placements, items, order, visibleCount, highlightId, showNumbers = false, about, delay = 0, gap = 0.022 }: BoxesProps) {
  const step = useMemo(() => new Map(order.map((id, i) => [id, i + 1])), [order])
  const [hovered, setHovered] = useState<string | null>(null)
  /** Boxes that were already in, so only new ones wait for their turn. */
  const before = useRef(0)
  useEffect(() => { before.current = visibleCount }, [visibleCount])

  return placements.map((p) => {
    const item = items.get(p.sku)
    const n = step.get(p.id) ?? 0
    if (!item || n > visibleCount) return null
    const isLatest = highlightId === undefined ? n === visibleCount && visibleCount < placements.length : p.id === highlightId
    const isHover = hovered === p.id
    const d = orientedDims(item, p.orientation)
    const at = toScene(space, { x: p.x + d.dx / 2, y: p.y + d.dy / 2, z: p.z + d.dz / 2 })
    return (
      <Box
        key={p.id}
        at={at}
        size={[d.dx * S, d.dz * S, d.dy * S]}
        colour={isLatest ? COLOURS.highlight : COLOURS[categoryOf(item)]}
        lit={isLatest || isHover}
        through={p.id === highlightId}
        door={space.length * S}
        step={n}
        before={before}
        delay={delay}
        gap={gap}
        onHover={about ? (on) => setHovered((h) => (on ? p.id : h === p.id ? null : h)) : undefined}
      >
        {showNumbers && (
          <Html position={[0, (d.dz * S) / 2, 0]} center zIndexRange={[10, 0]} className="scene-text pointer-events-none select-none text-xs font-semibold">{n}</Html>
        )}
        {about && isHover && (
          <Html position={[0, (d.dz * S) / 2 + 0.05, 0]} center className="pointer-events-none" zIndexRange={[30, 20]}>{about(p, n)}</Html>
        )}
      </Box>
    )
  })
}

interface BoxProps {
  at: [number, number, number]
  size: [number, number, number]
  colour: string
  lit: boolean
  /** Its outline shows through whatever is in front of it. */
  through: boolean
  door: number
  step: number
  before: RefObject<number>
  delay: number
  gap: number
  onHover?: (on: boolean) => void
  children?: ReactNode
}

function Box({ at, size, colour, lit, through, door, step, before, delay, gap, onHover, children }: BoxProps) {
  const still = useReducedMotion()
  const group = useRef<Group>(null)
  const wait = useRef<number | null>(null)
  const [x, y, z] = at
  /** False while it waits for its turn. A box nobody can see must not answer to the cursor. */
  const [here, setHere] = useState(false)

  // Runs before the parent's effect, so `before` still says how many boxes were in.
  useLayoutEffect(() => {
    if (wait.current !== null || !group.current) return
    // A long load may not keep anyone waiting: the last box starts within about 1.5 seconds.
    wait.current = still ? 0 : (before.current === 0 ? delay : 0) + Math.min(1.5 + delay, Math.max(0, step - before.current - 1) * gap)
    group.current.position.set(still ? x : door + 0.9 + size[0] / 2, still ? y : y + 0.12, z)
    group.current.visible = still
  }, [still, before, step, delay, gap, door, size, x, y, z])

  useFrame((_, delta) => {
    const g = group.current
    if (!g || wait.current === null) return
    if (wait.current > 0) { wait.current -= delta; return }
    if (!here) { g.visible = true; setHere(true) }
    if (g.position.x === x && g.position.y === y && g.position.z === z) return
    if (still || Math.abs(g.position.x - x) + Math.abs(g.position.y - y) + Math.abs(g.position.z - z) < 0.002) { g.position.set(x, y, z); return }
    // Along the truck first and down last, the way a person sets a box down.
    g.position.x = follow(g.position.x, x, 6.5, delta)
    g.position.z = follow(g.position.z, z, 8, delta)
    g.position.y = follow(g.position.y, y, Math.abs(g.position.x - x) > 0.25 ? 1 : 10, delta)
  })

  return (
    <group ref={group}>
      <mesh
        geometry={CUBE}
        scale={size}
        onPointerOver={here && onHover ? ((e) => { e.stopPropagation(); onHover(true) }) : undefined}
        onPointerOut={onHover && (() => onHover(false))}
      >
        <meshStandardMaterial color={colour} emissive={colour} emissiveIntensity={lit ? 0.28 : 0.12} roughness={0.55} metalness={0.05} polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1} />
      </mesh>
      <lineSegments geometry={CUBE_EDGES} scale={size} raycast={() => null} renderOrder={through ? 5 : 0}>
        <lineBasicMaterial key={String(through)} color={lit ? '#ffffff' : '#160a33'} depthTest={!through} transparent={through} />
      </lineSegments>
      {here && children}
    </group>
  )
}
