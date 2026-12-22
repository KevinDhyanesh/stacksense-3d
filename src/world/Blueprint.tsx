import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { AdditiveBlending, BackSide, BufferGeometry, Color, Float32BufferAttribute, FrontSide, Plane, Raycaster, Vector2, Vector3, type Points, type ShaderMaterial } from 'three'
import { easeOut, follow, useReducedMotion } from './motion'

const vertex = /* glsl */ `
  uniform vec2 uCursor;
  uniform vec3 uKeep;
  uniform float uDip;
  varying vec2 vAt;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vAt = world.xz;
    // The sheet sinks under the cursor, but never under the vehicle.
    float d = distance(world.xz, uCursor);
    float outside = smoothstep(0.0, 1.2, length(max(abs(world.xz - vec2((uKeep.x + uKeep.y) * 0.5, 0.0)) - vec2((uKeep.y - uKeep.x) * 0.5, uKeep.z), 0.0)));
    world.y -= uDip * exp(-d * d / 1.6) * outside;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`
const fragment = /* glsl */ `
  uniform float uTime;
  uniform float uReach;
  uniform float uFade;
  uniform float uStrength;
  uniform vec2 uCursor;
  uniform vec3 uNear;
  uniform vec3 uFar;
  uniform vec3 uGlow;
  uniform vec3 uKeep;
  uniform float uShade;
  varying vec2 vAt;
  float grid(vec2 p) {
    vec2 g = abs(fract(p - 0.5) - 0.5) / fwidth(p);
    return 1.0 - min(min(g.x, g.y), 1.0);
  }
  void main() {
    float d = length(vAt);
    float major = grid(vAt);
    float minor = grid(vAt * 4.0) * (1.0 - smoothstep(4.0, 11.0, d));
    float fade = 1.0 - smoothstep(uFade * 0.25, uFade, d);
    float drawn = 1.0 - smoothstep(uReach - 1.5, uReach, d);
    float front = drawn * smoothstep(uReach - 4.0, uReach - 0.5, d);
    float ring = mod(uTime * 1.6, uFade * 1.3);
    float pulse = exp(-pow((d - ring) * 0.9, 2.0));
    float cursor = exp(-pow(distance(vAt, uCursor) / 1.5, 2.0));
    vec3 colour = mix(uNear, uFar, smoothstep(uFade * 0.12, uFade * 0.65, d));
    colour = mix(colour, uGlow, clamp(cursor + pulse * 0.6 + front, 0.0, 1.0));
    float line = major * (0.5 + pulse * 0.4 + cursor * 0.6 + front) + minor * (0.12 + cursor * 0.4);
    // A soft shadow under what stands here.
    vec2 off = max(abs(vAt - vec2((uKeep.x + uKeep.y) * 0.5, 0.0)) - vec2((uKeep.y - uKeep.x) * 0.5 - 0.3, uKeep.z - 0.3), 0.0);
    float shade = uShade * exp(-dot(off, off) * 5.0);
    float ink = clamp((line + cursor * 0.05) * fade * drawn * uStrength, 0.0, 1.0) * (1.0 - shade * 0.7);
    float alpha = max(ink, shade * 0.75);
    gl_FragColor = vec4(mix(vec3(0.02, 0.008, 0.06), colour, ink / max(alpha, 0.001)), alpha);
  }
`

const VIOLET = new Color('#8b4dff')
const MAGENTA = new Color('#ff5cc8')
const CYAN = new Color('#4fe3f5')

/** Scratch values for finding the spot under the cursor. */
const aim = { ray: new Raycaster(), plane: new Plane(new Vector3(0, 1, 0), 0), at: new Vector3(), ndc: new Vector2() }

export interface BlueprintProps {
  /** Height of the ground. */
  ground: number
  /** Height of the grid overhead. */
  ceiling: number
  /** How far the grid can be seen. */
  fade: number
  /** What stands on the floor: from x, to x, and half its width. */
  keep: [number, number, number]
  /** Seconds the floor takes to spread out. */
  spread?: number
}

/** The drawn world everything stands in: a grid below and above, slow stars, and a glow that follows the cursor. */
export function Blueprint({ ground, ceiling, fade, keep, spread = 1.6 }: BlueprintProps) {
  const still = useReducedMotion()
  const floor = useRef<ShaderMaterial>(null)
  const sky = useRef<ShaderMaterial>(null)
  const stars = useRef<Points>(null)
  const began = useRef<number | null>(null)
  const mouse = useRef({ x: 0, y: 0, inside: false })

  // The window, not the canvas: text and buttons lie over the canvas and must not stop the glow.
  useEffect(() => {
    const move = (e: PointerEvent) => { mouse.current = { x: e.clientX, y: e.clientY, inside: true } }
    const leave = () => { mouse.current.inside = false }
    window.addEventListener('pointermove', move)
    document.documentElement.addEventListener('pointerleave', leave)
    return () => {
      window.removeEventListener('pointermove', move)
      document.documentElement.removeEventListener('pointerleave', leave)
    }
  }, [])

  const uniforms = useMemo(() => {
    const base = () => ({
      uTime: { value: 0 }, uReach: { value: 0 }, uFade: { value: 20 }, uStrength: { value: 1 }, uDip: { value: 0 },
      uCursor: { value: new Vector2(0, 999) }, uKeep: { value: new Vector3(-1, 1, 1) }, uShade: { value: 0 }, uGlow: { value: CYAN },
    })
    return { floor: { ...base(), uNear: { value: VIOLET }, uFar: { value: MAGENTA } }, sky: { ...base(), uNear: { value: CYAN }, uFar: { value: VIOLET } } }
  }, [])

  const starField = useMemo(() => {
    // The same stars every time.
    let seed = 7
    const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
    const points = Array.from({ length: 420 }, () => {
      const angle = random() * Math.PI * 2
      const far = 6 + random() * 30
      return [Math.cos(angle) * far, random() * 14, Math.sin(angle) * far]
    }).flat()
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(points, 3))
    return g
  }, [])
  useEffect(() => () => starField.dispose(), [starField])

  useFrame(({ camera, clock, gl }, delta) => {
    began.current ??= clock.elapsedTime
    const time = clock.elapsedTime - began.current
    const reach = still ? fade * 2 : easeOut(time / spread) * fade * 1.4
    const { x, y, inside } = mouse.current
    const area = gl.domElement.getBoundingClientRect()
    aim.ndc.set(((x - area.left) / area.width) * 2 - 1, -((y - area.top) / area.height) * 2 + 1)
    const over = inside && Math.abs(aim.ndc.x) <= 1 && Math.abs(aim.ndc.y) <= 1
    aim.ray.setFromCamera(aim.ndc, camera)
    for (const [material, height, dip, strength] of [[floor.current, ground, 0.45, 1], [sky.current, ceiling, 0, 0.95]] as const) {
      if (!material) continue
      const u = material.uniforms
      aim.plane.constant = -height
      const hit = over && aim.ray.ray.intersectPlane(aim.plane, aim.at)
      if (hit) {
        const rate = still ? 60 : 9
        u.uCursor.value.set(follow(u.uCursor.value.x, hit.x, rate, delta), follow(u.uCursor.value.y > 900 ? hit.z : u.uCursor.value.y, hit.z, rate, delta))
      }
      u.uDip.value = follow(u.uDip.value, hit && !still ? dip : 0, 5, delta)
      u.uTime.value = still ? 0 : time
      u.uReach.value = reach
      u.uFade.value = fade
      u.uStrength.value = strength
      u.uKeep.value.set(...keep)
      if (material === floor.current) u.uShade.value = still ? 1 : easeOut((time - 0.8) / 1.5)
    }
    if (stars.current && !still) stars.current.rotation.y = time * 0.012 + aim.ndc.x * (over ? 0.02 : 0)
  })

  const size = fade * 2.2
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, ground, 0]} raycast={() => null} frustumCulled={false} renderOrder={-2}>
        <planeGeometry args={[size, size, 200, 200]} />
        <shaderMaterial ref={floor} vertexShader={vertex} fragmentShader={fragment} uniforms={uniforms.floor} transparent depthWrite={false} side={FrontSide} />
      </mesh>
      {/* Back side only, so it is never in the way when looking down from above it. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, ceiling, 0]} raycast={() => null} frustumCulled={false} renderOrder={-2}>
        <planeGeometry args={[size, size]} />
        <shaderMaterial ref={sky} vertexShader={vertex} fragmentShader={fragment} uniforms={uniforms.sky} transparent depthWrite={false} side={BackSide} />
      </mesh>
      <points ref={stars} geometry={starField} position={[0, ground, 0]} raycast={() => null} renderOrder={-1}>
        <pointsMaterial color="#e6dcff" size={1.8} sizeAttenuation={false} transparent opacity={0.75} depthWrite={false} blending={AdditiveBlending} />
      </points>
    </>
  )
}

/** Light for the models and boxes: cool from above, violet and magenta from the sides. */
export function BlueprintLights({ span }: { span: number }) {
  return (
    <>
      <hemisphereLight args={['#d9ccff', '#3b1766', 1.5]} />
      <directionalLight position={[4, 9, 6]} intensity={1.9} color="#f4efff" />
      <directionalLight position={[-6, 3, -5]} intensity={1.1} color="#ff6fd0" />
      <pointLight position={[-span, span * 0.5, span]} intensity={span * span * 2.4} color="#6ee7ff" />
    </>
  )
}
