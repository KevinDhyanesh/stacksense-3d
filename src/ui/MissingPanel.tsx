import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { replanFull, type SpacePreset } from '@/engine'
import { applyMissing, missingInput, planWithout, type LoadingSession } from '@/loading/session'
import { PlanChanges } from './PlanChanges'

interface MissingPanelProps {
  session: LoadingSession
  space: SpacePreset
  /** How many boxes of this product are still to come. */
  most: number
  /** `moved` is how many other boxes got a new place. */
  onAccept: (next: LoadingSession, moved: number) => void
  onCancel: () => void
}

/** Shows what a missing box changes in the plan before the loader accepts it. */
export function MissingPanel({ session, space, most, onAccept, onCancel }: MissingPanelProps) {
  const [chosen, setCount] = useState(1)
  const count = Math.min(chosen, most) // another tab may have reported some already
  const { input, plan, full } = useMemo(() => {
    const input = missingInput(session, space, count)
    return { input, plan: planWithout(session, space, count), full: replanFull(input) }
  }, [session, space, count])

  return (
    <section className="space-y-3 rounded-lg border-2 border-warning p-3 text-sm" aria-label="Missing box">
      <h3 className="font-semibold">Missing: {input.items.find((i) => i.sku === input.sku)?.name}</h3>
      {most > 1 && (
        <label className="flex items-center justify-between gap-2">
          How many are missing?
          <select value={count} onChange={(e) => setCount(Number(e.target.value))} className="h-10 rounded-md border border-input bg-background px-2">
            {Array.from({ length: most }, (_, i) => <option key={i} value={i + 1}>{i + 1} of {most}</option>)}
          </select>
        </label>
      )}
      <PlanChanges session={session} plan={plan} full={full} />
      <Button className="h-11 w-full" onClick={() => onAccept(applyMissing(session, input.sku, count, plan), plan.changed.length)}>Go on without {count === 1 ? 'it' : 'them'}</Button>
      <Button className="h-11 w-full" variant="outline" onClick={onCancel}>Cancel</Button>
    </section>
  )
}
