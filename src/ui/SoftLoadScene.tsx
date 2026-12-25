import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PerspectiveCamera } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { buildModel } from '@/world/models'
import { SoftCanvas, type Project } from '@/world/SoftCanvas'
import { softBoxes, softModel } from '@/world/softLoad'
import { BoxCard } from './BoxCard'
import type { LoadSceneProps } from './LoadScene'
import { FROM, S, toScene, wholeView } from './scene'

/** LoadScene for a browser without WebGL: the same vehicle, boxes and camera, drawn in plain code and without the motion. */
export function SoftLoadScene({ space, placements, catalog, order, visibleCount, loadOnTop, showNumbers, highlightId, centreOfGravity, covered }: LoadSceneProps) {
  const model = useMemo(() => buildModel(space), [space])
  const items = useMemo(() => new Map(catalog.map((i) => [i.sku, i])), [catalog])
  const step = useMemo(() => new Map(order.map((id, i) => [id, i + 1])), [order])
  const [L, W, H] = [space.length * S, space.width * S, space.height * S]
  const span = Math.max(L, W, H)

  const controls = useRef<OrbitControls | null>(null)
  /** The side of the vehicle the person looks from. That side turns clear. */
  const [from, setFrom] = useState<'near' | 'far' | null>('near')
  const seen = useRef('')

  const shown = useMemo(() => placements.filter((p) => items.has(p.sku) && (step.get(p.id) ?? 0) <= visibleCount), [placements, items, step, visibleCount])
  const lit = highlightId === undefined ? (visibleCount < placements.length ? (order[visibleCount - 1] ?? null) : null) : highlightId
  // Camera on the z > 0 side: the drop side over there is sideFar.
  const vehicle = useMemo(() => softModel(space, model, span, from === 'near' ? 'sideFar' : from === 'far' ? 'sideNear' : undefined), [space, model, span, from])
  const boxes = useMemo(() => softBoxes(space, shown, items, lit, span), [space, shown, items, lit, span])
  const solids = useMemo(() => [...vehicle.solids, ...boxes.solids], [vehicle, boxes])
  const inks = useMemo(() => [...vehicle.inks, ...boxes.inks], [vehicle, boxes])

  const aim = useCallback((camera: PerspectiveCamera, { width, height }: { width: number; height: number }) => {
    const { left, right, top, bottom } = covered
    const view = wholeView({ L, W, H }, model, { width, height }, covered)
    camera.aspect = width / height
    camera.setViewOffset(width, height, (right - left) / 2, (bottom - top) / 2, width, height)
    // A new vehicle gets a view of the whole of it. After that the view belongs to the person.
    if (seen.current !== space.id) {
      seen.current = space.id
      camera.position.copy(FROM).multiplyScalar(view.distance).add(view.target)
      camera.lookAt(view.target)
      setFrom('near')
      controls.current?.target.copy(view.target)
    }
    if (controls.current) {
      controls.current.minDistance = span * 0.4
      controls.current.maxDistance = view.distance * 1.3
      controls.current.update()
    }
  }, [covered, L, W, H, model, space.id, span])

  const control = useCallback((camera: PerspectiveCamera, canvas: HTMLCanvasElement, moved: () => void) => {
    const c = new OrbitControls(camera, canvas)
    c.maxPolarAngle = Math.PI * 0.495
    c.addEventListener('change', moved)
    controls.current = c
    seen.current = '' // the first aim sets the target too
    return () => { c.dispose(); controls.current = null }
  }, [])
  useEffect(() => {
    const c = controls.current
    if (!c) return
    const turned = () => setFrom(c.object.position.z > W / 2 ? 'near' : c.object.position.z < -W / 2 ? 'far' : null)
    c.addEventListener('change', turned)
    return () => c.removeEventListener('change', turned)
  }, [W])

  const over = useCallback((ctx: CanvasRenderingContext2D, project: Project) => {
    const at = (x: number, y: number, z: number) => project(x - L / 2, y, z - W / 2)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    const write = (text: string, p: { x: number; y: number } | null, weight: number) => {
      if (!p) return
      ctx.font = `${weight} 12px Jura, sans-serif`
      ctx.strokeStyle = '#0e0720cc'
      ctx.lineWidth = 4
      ctx.strokeText(text, p.x, p.y)
      ctx.fillStyle = '#fff'
      ctx.fillText(text, p.x, p.y)
    }
    if (centreOfGravity && visibleCount >= placements.length) {
      const [x, y, z] = toScene(space, centreOfGravity)
      ctx.strokeStyle = ctx.fillStyle = '#fff'
      ctx.lineWidth = 2
      ctx.beginPath()
      for (let i = 0; i <= 32; i++) {
        const p = at(x + Math.cos((i / 16) * Math.PI) * span * 0.018, 0, z + Math.sin((i / 16) * Math.PI) * span * 0.018)
        if (p) ctx.lineTo(p.x, p.y)
      }
      ctx.stroke()
      const p = at(x, y, z)
      if (p) { ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, Math.PI * 2); ctx.fill() }
    }
    if (showNumbers) {
      for (const p of shown) {
        const top = boxTop(p.id)
        write(String(step.get(p.id)), top, 700)
      }
    }
    write(space.kind === 'pallet' ? 'Front' : 'Door / tailgate', at(L, H + 0.1, W / 2), 500)
    write(space.kind === 'vehicle' ? 'Front (cab)' : 'Back', at(0, H + 0.1, W / 2), 500)
    write('Left', at(L / 2, H + 0.1, W), 500)
    write('Right', at(L / 2, H + 0.1, 0), 500)

    function boxTop(id: string) {
      const solid = boxes.solids[shown.findIndex((p) => p.id === id)]
      const low = [Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity]
      for (let i = 0; i < solid.at.length; i += 3) {
        low[0] = Math.min(low[0], solid.at[i]); low[1] = Math.min(low[1], solid.at[i + 2])
        high[0] = Math.max(high[0], solid.at[i]); high[1] = Math.max(high[1], solid.at[i + 1]); high[2] = Math.max(high[2], solid.at[i + 2])
      }
      return project((low[0] + high[0]) / 2, high[1], (low[1] + high[2]) / 2)
    }
  }, [L, W, H, span, space, centreOfGravity, visibleCount, placements.length, showNumbers, shown, step, boxes])

  const [point, setPoint] = useState<{ id: number; x: number; y: number } | null>(null)
  const pointed = point && shown[point.id - 1]
  return (
    <>
      <SoftCanvas
        fov={42}
        solids={solids}
        inks={inks}
        ground={-model.ground}
        keep={[-L / 2 - model.front, L / 2, W / 2]}
        fade={Math.max(16, span * 3.2)}
        aim={aim}
        over={over}
        control={control}
        onPoint={(id, x, y) => setPoint((was) => (id ? { id, x, y } : was && null))}
      />
      {point && pointed && (
        <div className="pointer-events-none absolute -translate-x-1/2" style={{ left: point.x, top: point.y + 18 }}>
          <BoxCard p={pointed} item={items.get(pointed.sku)!} step={step.get(pointed.id) ?? 0} onTop={loadOnTop[pointed.id] ?? 0} />
        </div>
      )}
    </>
  )
}
