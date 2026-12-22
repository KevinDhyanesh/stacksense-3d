import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { BackSide, FrontSide, type Group, type LineBasicMaterial, type Material, type Mesh } from 'three'
import { mergeModel, type Finish, type SpaceModel } from './models'
import { clamp01, easeInOut, follow, useReducedMotion } from './motion'

const PAINT = { color: '#8038e8', metalness: 0.2, roughness: 0.4, emissive: '#2a0d5e' }
/** How solid the side between you and the load is. */
const CLEAR = 0.16

const LOOK: Record<Finish, { color: string; metalness?: number; roughness?: number; emissive?: string; opacity?: number }> = {
  paint: PAINT,
  sideNear: PAINT,
  sideFar: PAINT,
  trim: { color: '#22143f', metalness: 0.2, roughness: 0.7 },
  glass: { color: '#3d5c9e', metalness: 0.3, roughness: 0.15, emissive: '#122c55', opacity: 0.92 },
  metal: { color: '#b7a8ea', metalness: 0.4, roughness: 0.38 },
  headlamp: { color: '#fff6dc', emissive: '#ffe9b0' },
  taillamp: { color: '#ff3d74', emissive: '#e0124f' },
  wall: { color: '#6a34c4', metalness: 0.2, roughness: 0.55, emissive: '#1c0b42' },
}

interface ModelViewProps {
  model: SpaceModel
  /** Seconds the drawing takes, and how long it waits first. */
  seconds?: number
  delay?: number
  /** Width of the loading space. Given, the side nearest to you turns clear so it never hides a box. */
  seeThrough?: number
}

/** A vehicle, container or pallet. Its lines are drawn first, from the front to the back, and then it turns solid. */
export function ModelView({ model, seconds = 1.1, delay = 0, seeThrough }: ModelViewProps) {
  const still = useReducedMotion()
  const merged = useMemo(() => mergeModel(model), [model])
  const faces = useRef<Group>(null)
  const ink = useRef<LineBasicMaterial>(null)
  const began = useRef<number | null>(null)
  const finished = useRef(false)
  const sides = useRef({ sideNear: 1, sideFar: 1 })

  useEffect(() => {
    began.current = null
    finished.current = false
    return () => {
      merged.lines.dispose()
      for (const f of merged.faces) f.geometry.dispose()
    }
  }, [merged])

  useFrame(({ clock, camera }, delta) => {
    if (!faces.current || !ink.current) return
    if (finished.current && seeThrough === undefined) return
    began.current ??= clock.elapsedTime
    const t = still ? 1 : clamp01((clock.elapsedTime - began.current - delay) / seconds)
    const solid = easeInOut((t - 0.45) / 0.55)
    if (!finished.current) {
      merged.lines.setDrawRange(0, Math.floor((merged.lines.getAttribute('position').count / 2) * easeInOut(t / 0.75)) * 2)
      ink.current.opacity = 0.95 - 0.45 * solid
      faces.current.visible = solid > 0
    }
    // The model stands in the middle, so z tells which side the camera is on.
    const half = (seeThrough ?? 0) / 2
    const rate = still ? 1000 : 8
    if (seeThrough !== undefined) {
      sides.current.sideNear = follow(sides.current.sideNear, camera.position.z < -half ? CLEAR : 1, rate, delta)
      sides.current.sideFar = follow(sides.current.sideFar, camera.position.z > half ? CLEAR : 1, rate, delta)
    }
    for (const mesh of faces.current.children as Mesh[]) {
      const finish = mesh.name as Finish
      const isSide = finish === 'sideNear' || finish === 'sideFar'
      if (finished.current && !isSide) continue
      const material = mesh.material as Material
      const share = isSide ? sides.current[finish] : 1
      material.opacity = (LOOK[finish].opacity ?? 1) * solid * (share > 0.995 ? 1 : share)
      // See-through only while it appears. A solid truck must hide what is behind it.
      const clear = material.opacity < 1
      if (material.transparent !== clear) { material.transparent = clear; material.needsUpdate = true }
      material.depthWrite = !clear || (solid > 0.6 && !isSide)
    }
    finished.current = t === 1
  })

  return (
    <group>
      <group ref={faces} visible={false}>
        {merged.faces.map(({ finish, geometry }) => (
          <mesh key={finish} name={finish} geometry={geometry} raycast={() => null}>
            <meshStandardMaterial {...LOOK[finish]} transparent opacity={0} side={finish === 'wall' ? BackSide : FrontSide} polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1} />
          </mesh>
        ))}
      </group>
      <lineSegments geometry={merged.lines} raycast={() => null} frustumCulled={false}>
        <lineBasicMaterial ref={ink} color="#cdb4ff" transparent opacity={0.95} depthWrite={false} />
      </lineSegments>
    </group>
  )
}
