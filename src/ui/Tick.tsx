import { cn } from '@/lib/utils'

/** A checkbox whose tick draws itself. `draw` false shows it already ticked, `on` false leaves it empty. */
export function Tick({ on = true, draw = true, className }: { on?: boolean; draw?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden className={cn('tick size-5 shrink-0', on && 'tick-on', on && draw && 'tick-draw', className)}>
      <rect x="2" y="2" width="20" height="20" rx="5" />
      {on && <path d="M7 12.5l3.4 3.5L17.2 8.6" pathLength={1} />}
    </svg>
  )
}
