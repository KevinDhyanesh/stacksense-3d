import { ChevronDown, ChevronUp } from 'lucide-react'
import { useEffect, useRef, useState, type ComponentProps, type PointerEvent } from 'react'
import { cn } from '@/lib/utils'
import { stepped, turning } from './rolling'

interface Props extends Omit<ComponentProps<'input'>, 'type' | 'value' | 'onChange' | 'min' | 'max'> {
  value: string | number
  min?: number
  max?: number
  onValue: (text: string) => void
}

/** A number box. The arrows roll the digits up or down, like the date window of a watch. Typing works as usual. */
export function NumberInput({ value, min = 0, max, onValue, className, ...input }: Props) {
  const box = useRef<HTMLInputElement>(null)
  const [roll, setRoll] = useState<{ from: string; to: string; way: 1 | -1; id: number } | null>(null)
  const text = String(value)

  const step = (way: 1 | -1) => {
    const to = stepped(text, way, min, max)
    if (to === text) return
    setRoll((last) => ({ from: text, to, way, id: (last?.id ?? 0) + 1 }))
    onValue(to)
  }

  // Holding an arrow keeps counting. The timer always calls the newest step.
  const latest = useRef(step)
  useEffect(() => { latest.current = step })
  const timer = useRef<number | undefined>(undefined)
  const release = () => window.clearTimeout(timer.current)
  useEffect(() => release, [])
  const hold = (e: PointerEvent, way: 1 | -1) => {
    if (e.button !== 0) return
    e.preventDefault() // the cursor stays in the box
    box.current?.focus()
    step(way)
    const again = () => { latest.current(way); timer.current = window.setTimeout(again, 120) }
    release()
    timer.current = window.setTimeout(again, 420)
  }

  const rolling = roll !== null && roll.to === text
  return (
    <span className={cn('number-input relative block h-8 w-16 overflow-hidden rounded border border-input bg-background/70 tabular-nums', className)}>
      <input
        {...input}
        ref={box}
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(e) => { setRoll(null); onValue(e.target.value) }}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
          e.preventDefault()
          step(e.key === 'ArrowUp' ? 1 : -1)
        }}
        className={cn('size-full bg-transparent pl-1.5 pr-5 text-right outline-none', rolling && 'text-transparent caret-foreground')}
      />
      {rolling && (
        <span key={roll.id} aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-end pr-5" onAnimationEnd={() => setRoll(null)}>
          {turning(roll.from, roll.to).map((d, i) => d.turns
            ? <span key={i} className={cn('digit', roll.way === 1 ? 'digit-up' : 'digit-down')}><span className="old">{d.from}</span><span className="new">{d.to}</span></span>
            : <span key={i}>{d.to}</span>)}
        </span>
      )}
      {/* The keyboard arrows do the same, so these stay out of the tab order. */}
      <span aria-hidden className="steps absolute inset-y-0 right-0 flex w-4.5 flex-col">
        {([1, -1] as const).map((way) => (
          <span key={way} onPointerDown={(e) => hold(e, way)} onPointerUp={release} onPointerLeave={release} onPointerCancel={release} className="flex flex-1 cursor-pointer items-center justify-center text-muted-foreground hover:bg-accent hover:text-ring">
            {way === 1 ? <ChevronUp className="size-3" /> : <ChevronDown className="size-3" />}
          </span>
        ))}
      </span>
    </span>
  )
}
