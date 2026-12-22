import { Play, Trash2, Upload } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { BILL_ACCEPT, estimateBoxes, readBill } from '@/bill/readFile'
import { applyEstimates, buildRows, finishReview, MAX_BOXES_PER_LINE, needsEstimate, startNewProduct, type ReviewRow } from '@/bill/review'
import { loadStore, saveStore } from '@/bill/store'
import { Button } from '@/components/ui/button'
import { SPACE_PRESETS, loadingSequence, pack, suggestSmallestSpace, validatePlan, type LoadLine, type Placement } from '@/engine'
import { CATALOG, SAMPLE_LOAD } from '@/engine/sample'
import { confirmBox, isDone, loadSession, nextBox, saveSession, SESSION_KEY, startSession, undoLast, type LoadingSession } from '@/loading/session'
import { BillReview } from '@/ui/BillReview'
import { COLOURS, HEAVY_KG } from '@/ui/colours'
import { LoadScene } from '@/ui/LoadScene'
import { LoadingGuide } from '@/ui/LoadingGuide'
import { StatsPanel } from '@/ui/StatsPanel'

const SAMPLE_BILLS = [
  { label: 'Excel', url: '/samples/dispatch-bill.xlsx' },
  { label: 'photo', url: '/samples/dispatch-bill.jpg' },
]

export default function App() {
  const [store, setStore] = useState(() => loadStore())
  const catalog = useMemo(() => [...CATALOG, ...store.items], [store])
  // Loading in progress. A refresh picks it up again, with the same bill and vehicle.
  const [restored] = useState(() => loadSession())
  const [session, setSession] = useState(restored.session)
  const [progressLost, setProgressLost] = useState(restored.lost)
  const [progressSaved, setProgressSaved] = useState(true)
  const [loadName, setLoadName] = useState(session?.loadName ?? 'sample dispatch')
  const [bill, setBill] = useState<{ name: string; rows: ReviewRow[]; warning?: string } | null>(null)
  const [billNotice, setBillNotice] = useState<string | null>(null)
  const [reading, setReading] = useState<string | null>(null)
  const [billError, setBillError] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const [presetId, setPresetId] = useState(session?.spaceId ?? 'tata-ace')
  const [lines, setLines] = useState<LoadLine[]>(session?.lines ?? SAMPLE_LOAD)
  /** What Clear removed, so it can be put back. */
  const [cleared, setCleared] = useState<{ loadName: string; lines: LoadLine[] } | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [showNumbers, setShowNumbers] = useState(false)
  const space = SPACE_PRESETS.find((p) => p.id === presetId)!

  const packed = useMemo(() => pack(lines, space), [lines, space])
  const items = useMemo(() => lines.map((l) => l.item), [lines])
  const sequence = useMemo(() => loadingSequence(packed.placements, items, space), [packed, items, space])
  // While loading, the plan is the one that loading started with, never a fresh one.
  const plan = session ?? packed
  const order = session?.order ?? sequence.order
  const current = session && nextBox(session)
  const result = useMemo(() => validatePlan(plan.placements, items, space), [plan.placements, items, space])
  const totalBoxes = lines.reduce((s, l) => s + l.quantity, 0)

  // Step slider: how many boxes (in loading order) to show. Shows all boxes again whenever the plan changes.
  const [step, setStep] = useState<{ plan: typeof packed; n: number } | null>(null)
  const visible = step?.plan === packed ? step.n : order.length
  const setVisible = (n: number) => setStep({ plan: packed, n })

  /** Where the loader says the current box is, while they are still telling. */
  const [preview, setPreview] = useState<Placement | null>(null)
  const shown = preview && preview.id === current ? plan.placements.map((p) => (p.id === preview.id ? preview : p)) : plan.placements

  const updateSession = (next: LoadingSession | null) => {
    setSession(next)
    setProgressSaved(saveSession(next))
  }
  // Another tab moved the same load on: follow it, so an old tab cannot save old progress over it.
  useEffect(() => {
    const follow = (e: StorageEvent) => {
      if (e.key !== SESSION_KEY) return
      const { session: latest, lost } = loadSession()
      if (lost) return
      setSession(latest)
      if (!latest) return
      setLoadName(latest.loadName)
      setPresetId(latest.spaceId)
      setLines(latest.lines)
    }
    window.addEventListener('storage', follow)
    return () => window.removeEventListener('storage', follow)
  }, [])
  const startLoading = () => {
    setProgressLost(false)
    updateSession(startSession({ loadName, space, lines, plan: packed }))
  }

  const setQty = (sku: string, quantity: number) => {
    setNote(null)
    setLines((ls) => ls.map((l) => (l.item.sku === sku ? { ...l, quantity: Math.max(0, Math.min(MAX_BOXES_PER_LINE, Math.floor(quantity) || 0)) } : l)))
  }

  const estimate = async (rows: ReviewRow[]) => {
    const names = rows.filter(needsEstimate).map((r) => r.line.description)
    if (names.length === 0) return
    setBillNotice('Estimating the size of new products...')
    try {
      const estimates = await estimateBoxes(names)
      setBill((b) => b && { ...b, rows: applyEstimates(b.rows, estimates) })
      setBillNotice(null)
    } catch (e) {
      setBillNotice((e as Error).message)
    }
  }

  const openBill = async (name: string, getFile: () => Promise<File>) => {
    setBillError(null)
    setBillNotice(null)
    setReading(name)
    try {
      const { lines: billed, warning } = await readBill(await getFile())
      const rows = buildRows(billed, catalog, store.aliases)
      setBill({ name, rows, warning })
      void estimate(rows)
    } catch (e) {
      setBillError((e as Error).message)
    } finally {
      setReading(null)
    }
  }

  const openSample = (url: string) => {
    const name = url.split('/').pop()!
    return openBill(name, async () => {
      const response = await fetch(url)
      if (!response.ok) throw new Error('The sample bill could not be loaded.')
      return new File([await response.blob()], name)
    })
  }

  const buildFromBill = () => {
    if (!bill) return
    const done = finishReview(bill.rows, store, CATALOG)
    const saved = saveStore(done.store)
    setStore(done.store)
    setLines(done.lines)
    setLoadName(bill.name)
    setCleared(null)
    setBill(null)
    suggest(done.lines)
    if (!saved) setBillError('The plan is ready, but this browser would not save the new products for next time.')
  }

  const clearLoad = () => {
    setCleared({ loadName, lines })
    setLines([])
    setNote(null)
    setBillError(null)
  }

  const undoClear = () => {
    if (!cleared) return
    setLoadName(cleared.loadName)
    setLines(cleared.lines)
    setCleared(null)
  }

  const suggest = (load: LoadLine[] = lines) => {
    const s = suggestSmallestSpace(load, { kind: 'vehicle' })
    if (s) {
      setPresetId(s.space.id)
      setNote(`Smallest vehicle that takes everything: ${s.space.name}.`)
    } else {
      setNote('No vehicle preset takes the whole load. Try a container or split the load.')
    }
  }

  return (
    <div className="flex h-screen flex-col">
      <header className="flex items-center gap-3 border-b px-6 py-3">
        <img src="/logo.svg" alt="" className="size-10 shrink-0" />
        <div>
          <h1 className="text-lg font-semibold">StackSense 3D</h1>
          <p className="text-sm text-muted-foreground">Bill to a safer, space-efficient 3D loading plan. Upload a bill, check the items, see the plan.</p>
        </div>
      </header>
      <main className="grid min-h-0 flex-1 grid-cols-[360px_1fr]">
        {session ? (
          <LoadingGuide
            session={session}
            space={space}
            saved={progressSaved}
            onConfirm={(id) => updateSession(confirmBox(session, id))}
            onUndo={() => updateSession(undoLast(session))}
            onReplan={(next) => { setLines(next.lines); updateSession(next) }}
            onPreview={setPreview}
            onEnd={() => updateSession(null)}
          />
        ) : (
        <aside className="space-y-6 overflow-y-auto border-r p-4">
          {progressLost && <p className="text-xs text-red-600" role="alert">The saved loading progress was damaged and could not be opened. Please start loading again.</p>}
          <section>
            <h2 className="mb-2 text-sm font-medium">Bill</h2>
            <input
              ref={fileInput}
              type="file"
              accept={BILL_ACCEPT}
              className="hidden"
              aria-label="Bill file"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = '' // so the same file can be chosen again
                if (file) void openBill(file.name, async () => file)
              }}
            />
            <Button className="w-full" onClick={() => fileInput.current?.click()} disabled={reading !== null || bill !== null}>
              <Upload /> {reading ? 'Reading the bill...' : 'Upload a bill'}
            </Button>
            <p className="mt-2 text-xs text-muted-foreground">
              Excel, CSV, PDF or photo. Or try a sample:{' '}
              {SAMPLE_BILLS.map((s, i) => (
                <span key={s.url}>
                  {i > 0 && ', '}
                  <button type="button" className="underline disabled:opacity-50" disabled={reading !== null || bill !== null} onClick={() => void openSample(s.url)}>{s.label}</button>
                </span>
              ))}
            </p>
            {billError && <p className="mt-2 text-xs text-red-600" role="alert">{billError}</p>}
          </section>

          <section>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="min-w-0 break-words text-sm font-medium">Load{lines.length > 0 && ` (${loadName})`}</h2>
              <Button size="sm" variant="outline" onClick={clearLoad} disabled={lines.length === 0 || reading !== null || bill !== null}><Trash2 /> Clear</Button>
            </div>
            {lines.length === 0 && (
              <p className="text-xs text-muted-foreground">
                Nothing to load yet. Upload a bill to start.
                {cleared && <>{' '}<button type="button" className="underline" onClick={undoClear}>Undo clear</button></>}
              </p>
            )}
            <table className="w-full text-xs">
              <tbody>
                {lines.map((l) => (
                  <tr key={l.item.sku}>
                    <td className="py-0.5 pr-2">
                      {l.item.name}
                      <span className="ml-1 text-muted-foreground">{l.item.weight} kg</span>
                      {l.item.fragile && <span className="ml-1 text-amber-600">fragile</span>}
                      {l.item.estimated && <span className="ml-1 text-amber-700">estimated size</span>}
                    </td>
                    <td className="w-14">
                      <input
                        type="number"
                        min={0}
                        max={MAX_BOXES_PER_LINE}
                        value={l.quantity}
                        onChange={(e) => setQty(l.item.sku, Number(e.target.value))}
                        className="w-14 rounded border px-1 py-0.5 text-right"
                        aria-label={`Quantity of ${l.item.name}`}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-sm font-medium">Space</h2>
              <Button size="sm" variant="outline" onClick={() => suggest()} disabled={lines.length === 0}>Suggest smallest</Button>
            </div>
            {note && <p className="mb-2 text-xs text-blue-700">{note}</p>}
            <select
              value={presetId}
              onChange={(e) => { setNote(null); setPresetId(e.target.value) }}
              className="w-full rounded-md border bg-background px-2 py-1.5 text-sm"
              aria-label="Space preset"
            >
              {SPACE_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            <p className="mt-2 text-xs text-muted-foreground">
              {space.length} × {space.width} × {space.height} mm, payload {space.maxPayload} kg
              {!space.verified && ' (approximate, to verify)'}
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-sm font-medium">Plan</h2>
            <StatsPanel space={space} result={result} placed={plan.placements.length} total={totalBoxes} />
            {plan.unplaced.length > 0 && (
              <p className="mt-2 text-xs text-red-600">Did not fit ({plan.unplaced.length}): {plan.unplaced.join(', ')}</p>
            )}
            {plan.placements.length > 0 && (
              <p className={result.valid ? 'mt-3 text-sm text-green-600' : 'mt-3 text-sm text-red-600'}>
                {result.valid ? 'Validator: plan is valid' : 'Validator: plan has errors'}
              </p>
            )}
            <ul className="mt-1 space-y-1 text-xs">
              {result.violations.map((v, i) => (
                <li key={i} className={v.severity === 'error' ? 'text-red-600' : 'text-amber-600'}>
                  {v.severity === 'error' ? 'Error' : 'Warning'}: {v.message}
                </li>
              ))}
            </ul>
            <Button className="mt-3 w-full" onClick={startLoading} disabled={!result.valid || plan.placements.length === 0 || reading !== null || bill !== null}>
              <Play /> Start loading
            </Button>
          </section>
        </aside>
        )}

        <div className="relative min-h-0">
          {bill && !session && (
            <BillReview
              billName={bill.name}
              rows={bill.rows}
              catalog={catalog}
              warning={bill.warning}
              notice={billNotice}
              onChange={(change) => setBill((b) => b && { ...b, rows: change(b.rows) })}
              onNewProduct={(row) => void estimate([startNewProduct(row)])}
              onBuild={buildFromBill}
              onCancel={() => setBill(null)}
            />
          )}
          {/* isolate: the 3D labels set a huge z-index and would show through the bill table. */}
          <div className="absolute inset-0 isolate">
            <LoadScene
              space={space}
              placements={shown}
              catalog={items}
              order={order}
              visibleCount={session ? Math.min(session.confirmed + 1, order.length) : visible}
              highlightId={session ? current : undefined}
              loadOnTop={result.stats.loadOnTop}
              showNumbers={showNumbers}
              centreOfGravity={session && !isDone(session) ? null : result.stats.centreOfGravity}
            />
          </div>
          <div className="absolute left-3 top-3 rounded-md border bg-white/90 p-2 text-xs shadow-sm">
            <div className="flex items-center gap-3">
              <span><span style={{ color: COLOURS.heavy }}>■</span> heavy (≥ {HEAVY_KG} kg)</span>
              <span><span style={{ color: COLOURS.fragile }}>■</span> fragile</span>
              <span><span style={{ color: COLOURS.normal }}>■</span> other</span>
              <span>{current ? <><span style={{ color: COLOURS.highlight }}>■</span> load this now</> : '● centre of gravity'}</span>
            </div>
            <div className="mt-1 text-muted-foreground">Drag to rotate, scroll to zoom, hover a box for details.</div>
          </div>
          <div className="absolute inset-x-3 bottom-3 flex items-center gap-3 rounded-md border bg-white/90 px-3 py-2 text-xs shadow-sm">
            {session ? (
              <span className="flex-1">Only the boxes already loaded and the one to load now are shown.</span>
            ) : (<>
            <span className="whitespace-nowrap">Loading step {visible} of {order.length}</span>
            <input
              type="range"
              min={0}
              max={order.length}
              value={visible}
              onChange={(e) => setVisible(Number(e.target.value))}
              className="flex-1"
              aria-label="Loading step"
            />
            </>)}
            <label className="flex items-center gap-1 whitespace-nowrap">
              <input type="checkbox" checked={showNumbers} onChange={(e) => setShowNumbers(e.target.checked)} />
              Step numbers
            </label>
          </div>
        </div>
      </main>
    </div>
  )
}
