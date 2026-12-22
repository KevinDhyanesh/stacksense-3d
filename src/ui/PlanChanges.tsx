import { skuOf, type Replan } from '@/engine'
import type { LoadingSession } from '@/loading/session'

const boxes = (n: number) => `${n} ${n === 1 ? 'box' : 'boxes'}`

/** What a new plan changes for the loader, in words. `full` is the plan that starts again, to compare. */
export function PlanChanges({ session, plan, full }: { session: LoadingSession; plan: Replan; full: Replan }) {
  const list = (ids: string[]) => {
    const counts = new Map<string, number>()
    for (const id of ids) counts.set(skuOf(id), (counts.get(skuOf(id)) ?? 0) + 1)
    return [...counts].map(([sku, n]) => `${n} × ${session.lines.find((l) => l.item.sku === sku)?.item.name ?? sku}`).join(', ')
  }
  const gained = session.unplaced.filter((id) => plan.order.includes(id))
  const fitsMore = plan.unplaced.length - full.unplaced.length

  return (<>
    <ul className="space-y-1" aria-live="polite">
      <li className="font-medium">{plan.changed.length === 0 ? 'No other box has to move.' : `${boxes(plan.changed.length)} will get a new place: ${list(plan.changed)}`}</li>
      {plan.lost.length > 0 && <li className="text-red-700">No longer fits: {list(plan.lost)}</li>}
      {gained.length > 0 && <li className="text-green-700">Now fits: {list(gained)}</li>}
      {session.confirmed > 0 && <li>{session.confirmed === 1 ? 'The box already loaded stays where it is.' : `The ${session.confirmed} boxes already loaded stay where they are.`}</li>}
    </ul>
    {plan.method === 'dependency' && (
      <p className="text-xs text-muted-foreground">
        Planning every remaining box again would change {boxes(full.changed.length)}{fitsMore > 0 && ` and fit ${fitsMore} more`}.
      </p>
    )}
  </>)
}
