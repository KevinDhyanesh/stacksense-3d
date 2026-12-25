import { useMemo } from 'react'
import { categoryOf, COLOURS } from './colours'
import { flatViews, type FlatBox } from './flat'
import type { LoadSceneProps } from './LoadScene'

/** Stands in for LoadScene where the browser cannot show 3D: the load drawn from above and from the side. */
export function FlatScene({ space, placements, catalog, order, visibleCount, showNumbers, highlightId, centreOfGravity, covered }: LoadSceneProps) {
  const views = useMemo(
    () => flatViews(space, placements, new Map(catalog.map((i) => [i.sku, i])), order, visibleCount),
    [space, placements, catalog, order, visibleCount],
  )
  const { length: L, width: W, height: H } = space
  const cog = visibleCount >= placements.length ? centreOfGravity : null
  const front = space.kind === 'vehicle' ? 'Front (cab)' : 'Back'
  const door = space.kind === 'pallet' ? 'Front' : 'Door / tailgate'
  const lit = (b: FlatBox) => (highlightId === undefined ? b.step === visibleCount && visibleCount < placements.length : b.p.id === highlightId)

  const view = (u: number, title: string, boxes: FlatBox[], h: number, dot: { x: number; y: number } | null) => (
    <>
      <text x={0} y={-u * 0.7} fontSize={u * 1.3} fill="#fff">{title}</text>
      <rect width={L} height={h} fill="#0e072099" stroke="#4fe3f5" strokeOpacity={0.6} strokeWidth={u / 10} />
      {boxes.map((b) => (
        <g key={b.p.id}>
          <title>{`Step ${b.step}: ${b.item.name}, ${b.item.weight} kg`}</title>
          <rect x={b.x} y={b.y} width={b.w} height={b.h} fill={lit(b) ? COLOURS.highlight : COLOURS[categoryOf(b.item)]} stroke="#160a33" strokeWidth={u / 8} />
          {showNumbers && <text x={b.x + b.w / 2} y={b.y + b.h / 2} fontSize={Math.min(u * 1.3, b.w * 0.5, b.h * 0.8)} fontWeight={600} textAnchor="middle" dominantBaseline="central" fill="#160a33">{b.step}</text>}
        </g>
      ))}
      {/* The box to load now keeps its outline even behind another box. */}
      {boxes.filter(lit).map((b) => <rect key={b.p.id} x={b.x} y={b.y} width={b.w} height={b.h} fill="none" stroke="#fff" strokeWidth={u / 4} pointerEvents="none" />)}
      {dot && <circle cx={dot.x} cy={dot.y} r={u * 0.5} fill="#fff" stroke="#160a33" strokeWidth={u / 8} pointerEvents="none" />}
    </>
  )

  /** Both views, one above the other or side by side. `u` is the unit of text and spacing, in millimetres. */
  const drawing = (beside: boolean, u: number, className: string) => (
    <svg
      className={`min-h-0 w-full flex-1 ${className}`}
      viewBox={`${-u * 0.5} ${-u * 2.2} ${(beside ? L * 2 + u : L) + u} ${(beside ? Math.max(W, H) + u * 2 : W + H + u * 4.7) + u * 2}`}
      role="img"
      aria-label={`The load in ${space.name}, from above and from the side`}
    >
      {view(u, 'From above', views.above, W, cog && { x: cog.x, y: W - cog.y })}
      <g transform={beside ? `translate(${L + u} 0)` : `translate(0 ${W + u * 2.7})`}>
        {view(u, 'From the left side', views.side, H, cog && { x: cog.x, y: H - cog.z })}
        <text x={0} y={H + u * 1.5} fontSize={u * 1.1} fill="#fff">{front}</text>
        <text x={L} y={H + u * 1.5} fontSize={u * 1.1} fill="#fff" textAnchor="end">{door}</text>
      </g>
    </svg>
  )

  return (
    <div className="absolute flex flex-col gap-2 px-4 pt-14 pb-12 md:pt-16" style={covered}>
      <p className="scene-text text-xs text-warning" role="status">
        No 3D in this browser, so the load is drawn flat.
        <span className="max-md:hidden"> Turning on hardware acceleration in the browser settings may bring 3D back.</span>
      </p>
      {drawing(false, Math.max(L, (W + H) * 1.4) / 45, 'max-md:hidden')}
      {/* A phone has a low, wide strip for the view. Only a long container still fits better one above the other. */}
      {drawing(L < (W + H) * 1.2, Math.max(L, (W + H) * 0.8) / 22, 'md:hidden')}
    </div>
  )
}
