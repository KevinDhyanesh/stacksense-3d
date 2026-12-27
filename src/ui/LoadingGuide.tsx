import { Check, MapPin, PackageX, Undo2 } from 'lucide-react'
import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Button } from '@/components/ui/button'
import { skuOf, type Placement, type SpacePreset } from '@/engine'
import { describeStep } from '@/loading/describe'
import { isDone, mayBeMissing, nextBox, type LoadingSession } from '@/loading/session'
import { MisplacedPanel } from './MisplacedPanel'
import { MissingPanel } from './MissingPanel'
import { Tick } from './Tick'

/** A second press this soon is a double click, not a second box. */
const REPEAT_MS = 700

const FACING = { vehicle: 'cab', container: 'end wall', pallet: 'back edge' }

/** Holding Enter must not press the button again and again. */
const ignoreHeldKey = (e: KeyboardEvent) => { if (e.repeat) e.preventDefault() }

interface LoadingGuideProps {
  session: LoadingSession
  space: SpacePreset
  /** False when this browser will not store the progress. */
  saved: boolean
  onConfirm: (id: string) => void
  onUndo: () => void
  /** The loader accepted a new plan. `moved` is how many other boxes got a new place. */
  onReplan: (next: LoadingSession, moved: number) => void
  /** Shows the box in 3D where the loader says it is. Null goes back to the plan. */
  onPreview: (at: Placement | null) => void
  onEnd: () => void
}

/** The panel a loader follows: one box at a time, confirm to lock it. */
export function LoadingGuide({ session, space, saved, onConfirm, onUndo, onReplan, onPreview, onEnd }: LoadingGuideProps) {
  const [stopping, setStopping] = useState(false)
  /** A problem being reported. Tied to the box, so the panel closes when the step changes. */
  const [report, setReport] = useState<{ id: string; kind: 'missing' | 'misplaced' } | null>(null)
  const reporting = report?.id === nextBox(session) ? report?.kind : undefined
  /** The tick draws itself only when a box goes in, not after an undo or a refresh. */
  const [count, setCount] = useState({ at: session.confirmed, grew: false })
  if (count.at !== session.confirmed) setCount({ at: session.confirmed, grew: session.confirmed > count.at })
  const lastPress = useRef(-Infinity)
  const items = useMemo(() => session.lines.map((l) => l.item), [session.lines])
  const steps = useMemo(() => {
    const plan = { placements: session.placements, order: session.order, liftOver: session.liftOver }
    return session.order.map((id) => describeStep(plan, items, space, id))
  }, [session.placements, session.order, session.liftOver, items, space])

  const id = nextBox(session)
  const now = id === null ? null : steps[session.confirmed]
  const after = steps[session.confirmed + 1]
  const total = steps.length

  const itemName = (sku: string) => items.find((i) => i.sku === sku)?.name ?? sku
  const leftOut = new Map<string, number>()
  for (const box of session.unplaced) {
    const name = itemName(skuOf(box))
    leftOut.set(name, (leftOut.get(name) ?? 0) + 1)
  }

  const press = (time: number, action: () => void) => {
    if (time - lastPress.current < REPEAT_MS) return
    lastPress.current = time
    setStopping(false)
    action()
  }

  return (
    <aside className="flex min-h-0 flex-col gap-3 overflow-y-auto glass pointer-events-auto border-[#c79bff40] p-4 max-md:border-t md:border-r md:p-5" aria-label="Loading guide">
      <div>
        <h2 className="break-words text-sm font-semibold">Loading {space.name} ({session.loadName})</h2>
        <div className="mt-2 h-2 rounded bg-muted" role="progressbar" aria-label="Boxes loaded" aria-valuemin={0} aria-valuemax={total} aria-valuenow={session.confirmed}>
          <div className="h-2 rounded bg-success transition-[width] duration-500" style={{ width: `${total > 0 ? (session.confirmed / total) * 100 : 100}%` }} />
        </div>
        <p className="mt-1.5 text-sm text-muted-foreground">{session.confirmed} of {total} boxes loaded. Left and right are as you face the {FACING[space.kind]}.</p>
      </div>

      {!saved && <p className="text-xs text-danger" role="alert">This browser is not saving your progress. Keep this page open until loading is done.</p>}
      {leftOut.size > 0 && (
        <p className="rounded-md border border-danger/50 p-2 text-xs text-danger">
          Not in this load, no room: {[...leftOut].map(([name, n]) => `${n} × ${name}`).join(', ')}
        </p>
      )}

      {session.missing.length > 0 && (
        <p className="rounded-md border border-warning/50 p-2 text-xs text-warning">
          Reported missing: {session.missing.map((m) => `${m.count} × ${itemName(m.sku)}`).join(', ')}
        </p>
      )}

      <p className="flex items-center gap-2 text-sm">
        <Tick key={session.confirmed} on={session.confirmed > 0} draw={count.grew} />
        {session.confirmed > 0
          ? <span className="min-w-0 truncate"><span className="text-success">Step {session.confirmed} loaded:</span> {steps[session.confirmed - 1].name}</span>
          : <span className="text-muted-foreground">No box loaded yet</span>}
      </p>

      <div aria-live="polite">
        {now ? (
          <section className="rounded-lg border-2 border-success p-3">
            <p className="font-display text-sm text-success">Step {now.step} of {total}</p>
            <h3 className="mt-1 text-lg font-semibold leading-snug">{now.name}</h3>
            <p className="text-sm text-muted-foreground">{now.size}, {now.weight}</p>
            {now.cautions.length > 0 && (
              <ul className="mt-2 space-y-1 text-sm text-warning">
                {now.cautions.map((c) => <li key={c}>{c}</li>)}
              </ul>
            )}
            <ul className="mt-3 space-y-1 text-sm">
              <li className="font-medium">{now.rest}</li>
              <li>{now.front}</li>
              <li>{now.side}</li>
              <li>{now.turn}</li>
            </ul>
          </section>
        ) : (
          <section className="rounded-lg border-2 border-success p-3">
            <h3 className="flex items-center gap-3 text-lg font-semibold">{total > 0 && <Tick draw={count.grew} className="size-8" />}{total === 0 ? 'Nothing left to load' : total === 1 ? 'The box is loaded' : `All ${total} boxes are loaded`}</h3>
            {leftOut.size > 0 && <p className="mt-1 text-sm text-danger">{session.unplaced.length} more did not fit and still need a vehicle.</p>}
          </section>
        )}
      </div>

      {id !== null && reporting === 'misplaced' ? (
        <MisplacedPanel
          key={id}
          id={id}
          session={session}
          space={space}
          onPreview={onPreview}
          onAccept={(next, moved) => { setReport(null); onReplan(next, moved) }}
          onCancel={() => setReport(null)}
        />
      ) : id !== null && reporting === 'missing' ? (
        <MissingPanel
          key={id}
          session={session}
          space={space}
          most={mayBeMissing(session, space)}
          onAccept={(next, moved) => { setReport(null); onReplan(next, moved) }}
          onCancel={() => setReport(null)}
        />
      ) : (<>
      {/* Different keys, so a press meant for the last box cannot land on Finish. */}
      {id === null
        ? <Button key="finish" size="xl" className="shrink-0 max-md:sticky max-md:bottom-0 max-md:z-10" onKeyDown={ignoreHeldKey} onClick={(e) => press(e.timeStamp, onEnd)}><Check /> Finish loading</Button>
        : <Button key="placed" size="xl" className="shrink-0 max-md:sticky max-md:bottom-0 max-md:z-10" onKeyDown={ignoreHeldKey} onClick={(e) => press(e.timeStamp, () => onConfirm(id))}><Check /> {after ? 'Placed, next box' : 'Placed, last box'}</Button>}
      <Button variant="outline" className="h-11" onClick={onUndo} disabled={session.confirmed === 0}><Undo2 /> Undo last</Button>
      {id !== null && (<>
        <Button variant="outline" className="h-11" onClick={() => setReport({ id, kind: 'misplaced' })}><MapPin /> I put it somewhere else</Button>
        <Button variant="outline" className="h-11" onClick={() => setReport({ id, kind: 'missing' })}><PackageX /> This box is missing</Button>
      </>)}
      </>)}

      {after && <p className="text-xs text-muted-foreground">Next: {after.name}, {after.weight}</p>}

      {session.confirmed > 0 && (
        <details className="text-xs">
          <summary className="cursor-pointer font-medium">Loaded and locked ({session.confirmed})</summary>
          <ol className="mt-1 space-y-0.5">
            {steps.slice(0, session.confirmed).reverse().map((s) => (
              <li key={s.step} className="flex items-center gap-1.5 text-muted-foreground"><Tick draw={count.grew && s.step === session.confirmed} className="size-3.5" /> {s.step}. {s.name}</li>
            ))}
          </ol>
        </details>
      )}

      {!isDone(session) && (
        <div className="mt-auto border-t pt-3 text-xs">
          {stopping ? (
            <div role="group" aria-label="Stop loading">
              <p className="mb-2">Stop loading? The app will forget which boxes are already in.</p>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => setStopping(false)}>Keep loading</Button>
                <Button size="sm" variant="destructive" onClick={onEnd}>Stop and forget</Button>
              </div>
            </div>
          ) : (
            <button type="button" className="min-h-11 underline" onClick={() => (session.confirmed === 0 ? onEnd() : setStopping(true))}>Stop loading</button>
          )}
        </div>
      )}
    </aside>
  )
}
