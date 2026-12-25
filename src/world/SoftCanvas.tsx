import { useEffect, useLayoutEffect, useRef } from 'react'
import { Matrix4, PerspectiveCamera, Vector3 } from 'three'
import { newFrame, render, type Frame, type Ink, type Solid } from './soft'

/** Where a point in the world is on the canvas, in CSS pixels, or null when it is behind the camera. */
export type Project = (x: number, y: number, z: number) => { x: number; y: number } | null

export interface SoftCanvasProps {
  fov: number
  solids: Solid[]
  inks: Ink[]
  /** Height of the ground, and what stands on it: from x, to x, and half its width. */
  ground: number
  keep: [number, number, number]
  /** How far the grid can be seen. */
  fade: number
  /** Points the camera. Called when the canvas changes size, and again when this function changes. */
  aim: (camera: PerspectiveCamera, size: { width: number; height: number }) => void
  /** Words and marks over the picture. */
  over?: (ctx: CanvasRenderingContext2D, project: Project) => void
  /** The camera is moved by hand here. Call `moved` after each move. Returns the clean-up. */
  control?: (camera: PerspectiveCamera, canvas: HTMLCanvasElement, moved: () => void) => () => void
  /** The id under the cursor, 0 for none. */
  onPoint?: (id: number, x: number, y: number) => void
}

/** The 3D picture without WebGL. It draws only when something changes: roughly while it turns, and finely once it rests. */
export function SoftCanvas(props: SoftCanvasProps) {
  const back = useRef<HTMLCanvasElement>(null)
  const front = useRef<HTMLCanvasElement>(null)
  const frame = useRef<Frame | null>(null)
  const lens = useRef<PerspectiveCamera | null>(null)
  const latest = useRef(props)
  const draw = useRef<(moving: boolean) => void>(() => {})
  const { fov, solids, inks, over, aim, control, onPoint } = props

  useLayoutEffect(() => { latest.current = props })

  useLayoutEffect(() => { lens.current = new PerspectiveCamera(fov, 1, 0.05, 200) }, [fov])

  useEffect(() => {
    const [a, b] = [back.current!, front.current!]
    let waiting = 0
    let rest = 0
    const paint = (fine: boolean) => {
      const { solids, inks, over } = latest.current
      const camera = lens.current!
      const width = a.clientWidth, height = a.clientHeight
      if (!width || !height) return
      // Two pixels for each one shown makes smooth edges.
      const scale = fine ? 2 : 1
      const w = Math.round(width * scale), h = Math.round(height * scale)
      if (b.width !== w || b.height !== h) { a.width = b.width = w; a.height = b.height = h }
      if (frame.current?.width !== w || frame.current.height !== h) frame.current = newFrame(w, h)
      camera.updateMatrixWorld()
      const view = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      const at = new Vector3()
      const project: Project = (x, y, z) => {
        if (at.set(x, y, z).applyMatrix4(camera.matrixWorldInverse).z > -0.05) return null
        at.applyMatrix4(camera.projectionMatrix)
        return { x: (at.x * 0.5 + 0.5) * width, y: (0.5 - at.y * 0.5) * height }
      }
      const under = a.getContext('2d')!
      under.setTransform(scale, 0, 0, scale, 0, 0)
      under.clearRect(0, 0, width, height)
      floor(under, project, latest.current)
      render(frame.current, view, solids, inks, scale)
      const ctx = b.getContext('2d')!
      ctx.setTransform(scale, 0, 0, scale, 0, 0)
      ctx.putImageData(new ImageData(new Uint8ClampedArray(frame.current.colour.buffer as ArrayBuffer), w, h), 0, 0)
      over?.(ctx, project)
    }
    draw.current = (moving) => {
      cancelAnimationFrame(waiting)
      clearTimeout(rest)
      waiting = requestAnimationFrame(() => paint(!moving))
      if (moving) rest = window.setTimeout(() => paint(true), 160)
    }
    const fit = () => {
      if (!a.clientWidth || !a.clientHeight) return
      latest.current.aim(lens.current!, { width: a.clientWidth, height: a.clientHeight })
      draw.current(false)
    }
    const watch = new ResizeObserver(fit)
    watch.observe(a)
    return () => { watch.disconnect(); cancelAnimationFrame(waiting); clearTimeout(rest) }
  }, [])

  useEffect(() => {
    const a = back.current!
    if (a.clientWidth && a.clientHeight) aim(lens.current!, { width: a.clientWidth, height: a.clientHeight })
    draw.current(false)
  }, [aim])
  useEffect(() => { draw.current(false) }, [solids, inks, over])
  useEffect(() => control?.(lens.current!, front.current!, () => draw.current(true)), [control])

  return (
    <div className="absolute inset-0">
      <canvas ref={back} className="absolute size-full" />
      <canvas
        ref={front}
        className="absolute size-full"
        onPointerMove={onPoint && ((e) => {
          const f = frame.current
          if (!f || e.buttons) return onPoint(0, 0, 0)
          const box = e.currentTarget.getBoundingClientRect()
          const x = e.clientX - box.left, y = e.clientY - box.top
          onPoint(f.ids[Math.floor((y / box.height) * f.height) * f.width + Math.floor((x / box.width) * f.width)] ?? 0, x, y)
        })}
        onPointerLeave={onPoint && (() => onPoint(0, 0, 0))}
      />
    </div>
  )
}

/** The grid on the ground, the stars, and the shadow of what stands there. */
function floor(ctx: CanvasRenderingContext2D, project: Project, { ground, keep, fade }: SoftCanvasProps) {
  const smooth = (from: number, to: number, v: number) => { const t = Math.min(1, Math.max(0, (v - from) / (to - from))); return t * t * (3 - 2 * t) }
  const line = (x1: number, z1: number, x2: number, z2: number, strength: number) => {
    const d = Math.hypot((x1 + x2) / 2, (z1 + z2) / 2)
    const alpha = strength * (1 - smooth(fade * 0.25, fade, d))
    if (alpha < 0.01) return
    const p = project(x1, ground, z1), q = project(x2, ground, z2)
    if (!p || !q) return
    const k = smooth(fade * 0.12, fade * 0.65, d)
    ctx.strokeStyle = `rgba(${139 + 116 * k},${77 + 15 * k},${255 - 55 * k},${alpha})`
    ctx.beginPath()
    ctx.moveTo(p.x, p.y)
    ctx.lineTo(q.x, q.y)
    ctx.stroke()
  }
  ctx.lineWidth = 1
  const far = Math.ceil(fade)
  for (let i = -far; i <= far; i++) for (let j = -far; j < far; j++) { line(i, j, i, j + 1, 0.6); line(j, i, j + 1, i, 0.6) }
  for (let i = -28; i <= 28; i++) if (i % 4) for (let j = -7; j < 7; j++) { line(i / 4, j, i / 4, j + 1, 0.13); line(j, i / 4, j + 1, i / 4, 0.13) }

  let seed = 7
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  ctx.fillStyle = '#e6dcffbf'
  for (let i = 0; i < 420; i++) {
    const angle = random() * Math.PI * 2, r = 6 + random() * 30, up = random() * 14
    const p = project(Math.cos(angle) * r, ground + up, Math.sin(angle) * r)
    if (p) ctx.fillRect(p.x, p.y, 1.4, 1.4)
  }

  ctx.fillStyle = 'rgba(5,2,15,0.16)'
  for (let i = 0; i < 6; i++) {
    const o = i * 0.09 - 0.2
    const corners = [[keep[0] - o, -keep[2] - o], [keep[1] + o, -keep[2] - o], [keep[1] + o, keep[2] + o], [keep[0] - o, keep[2] + o]].map(([x, z]) => project(x, ground, z))
    if (corners.some((c) => !c)) continue
    ctx.beginPath()
    corners.forEach((c) => ctx.lineTo(c!.x, c!.y))
    ctx.fill()
  }
}
