import type { SpacePreset, ValidationResult } from '@/engine'

function Bar({ label, value, max, unit, warnAt = 0.9 }: { label: string; value: number; max: number; unit: string; warnAt?: number }) {
  const ratio = max > 0 ? value / max : 0
  const colour = ratio > 1 ? 'bg-red-600' : ratio >= warnAt ? 'bg-amber-500' : 'bg-blue-600'
  return (
    <div>
      <div className="flex justify-between text-xs">
        <span>{label}</span>
        <span className="tabular-nums">
          {value.toFixed(unit === '%' ? 1 : 0)}
          {unit === '%' ? '%' : ` / ${max} ${unit}`}
        </span>
      </div>
      <div className="mt-1 h-2 rounded bg-muted">
        <div className={`h-2 rounded ${colour}`} style={{ width: `${Math.min(100, ratio * 100)}%` }} />
      </div>
    </div>
  )
}

/** Weight, volume and balance figures for the current plan. */
export function StatsPanel({ space, result, placed, total }: { space: SpacePreset; result: ValidationResult; placed: number; total: number }) {
  const { stats } = result
  const cog = stats.centreOfGravity
  // Round first so a tiny negative offset shows as 0.0%, not -0.0%.
  const pct = (v: number) => Math.round(v * 1000) / 10 || 0
  const lenOff = cog ? pct((cog.x - space.length / 2) / space.length) : 0
  const widOff = cog ? pct((cog.y - space.width / 2) / space.width) : 0
  const worst = Object.values(stats.loadOnTop).length ? Math.max(...Object.values(stats.loadOnTop)) : 0

  return (
    <div className="space-y-3">
      <Bar label="Boxes placed" value={placed} max={total} unit="boxes" warnAt={2} />
      <Bar label="Weight" value={stats.totalWeight} max={space.maxPayload} unit="kg" />
      <Bar label="Volume used" value={stats.volumeUtilisation * 100} max={100} unit="%" warnAt={2} />
      {cog && (
        <div className="text-xs">
          <div className="mb-1">Centre of gravity</div>
          <div className="grid grid-cols-2 gap-x-2 text-muted-foreground tabular-nums">
            <span>Front/back: {lenOff > 0 ? '+' : ''}{lenOff.toFixed(1)}%</span>
            <span>limit ±{((space.balance?.maxLengthOffset ?? 0) * 100).toFixed(0)}%</span>
            <span>Left/right: {widOff > 0 ? '+' : ''}{widOff.toFixed(1)}%</span>
            <span>limit ±{((space.balance?.maxWidthOffset ?? 0) * 100).toFixed(0)}%</span>
            <span>Height: {(cog.z / 1000).toFixed(2)} m</span>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">+ means toward the door or the right.</p>
        </div>
      )}
      <div className="text-xs text-muted-foreground">Most weight on any one box: {worst.toFixed(1)} kg</div>
    </div>
  )
}
