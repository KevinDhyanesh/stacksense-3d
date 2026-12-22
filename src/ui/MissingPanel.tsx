import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { replanFull, skuOf, type SpacePreset } from '@/engine'
import { applyMissing, missingInput, planWithout, type LoadingSession } from '@/loading/session'

const boxes = (n: number) => `${n} ${n === 1 ? 'box' : 'boxes'}`

interface MissingPanelProps {
  session: LoadingSession
  space: SpacePreset
  /** How many boxes of this product are still to come. */
  most: number
  onAccept: (next: LoadingSession) => void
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

  const name = (sku: string) => input.items.find((i) => i.sku === sku)?.name ?? sku
  const list = (ids: string[]) => {
    const counts = new Map<string, number>()
    for (const id of ids) counts.set(skuOf(id), (counts.get(skuOf(id)) ?? 0) + 1)
    return [...counts].map(([sku, n]) => `${n} × ${name(sku)}`).join(', ')
  }
  const gained = session.unplaced.filter((id) => plan.order.includes(id))

  return (
    <section className="space-y-3 rounded-lg border-2 border-amber-500 p-3 text-sm" aria-label="Missing box">
      <h3 className="font-semibold">Missing: {name(input.sku)}</h3>
      {most > 1 && (
        <label className="flex items-center justify-between gap-2">
          How many are missing?
          <select value={count} onChange={(e) => setCount(Number(e.target.value))} className="rounded-md border bg-background px-2 py-1">
            {Array.from({ length: most }, (_, i) => <option key={i} value={i + 1}>{i + 1} of {most}</option>)}
          </select>
        </label>
      )}
      <ul className="space-y-1" aria-live="polite">
        <li className="font-medium">{plan.changed.length === 0 ? 'No other box has to move.' : `${boxes(plan.changed.length)} will get a new place: ${list(plan.changed)}`}</li>
        {plan.lost.length > 0 && <li className="text-red-700">No longer fits: {list(plan.lost)}</li>}
        {gained.length > 0 && <li className="text-green-700">Now fits: {list(gained)}</li>}
        {session.confirmed > 0 && <li>{session.confirmed === 1 ? 'The box already loaded stays' : `The ${session.confirmed} boxes already loaded stay`} where {session.confirmed === 1 ? 'it is' : 'they are'}.</li>}
      </ul>
      {plan.method === 'dependency' && (
        <p className="text-xs text-muted-foreground">Planning every remaining box again would change {boxes(full.changed.length)}{full.unplaced.length < plan.unplaced.length && ` and fit ${plan.unplaced.length - full.unplaced.length} more`}.</p>
      )}
      <Button className="w-full" onClick={() => onAccept(applyMissing(session, input.sku, count, plan))}>Go on without {count === 1 ? 'it' : 'them'}</Button>
      <Button className="w-full" variant="outline" onClick={onCancel}>Cancel</Button>
    </section>
  )
}
