import { Play, Trash2, Upload } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { BILL_ACCEPT, estimateBoxes, readBill } from '@/bill/readFile'
import { applyEstimates, buildRows, finishReview, MAX_BOXES_PER_LINE, needsEstimate, startNewProduct, type ReviewRow } from '@/bill/review'
import { loadStore, saveStore } from '@/bill/store'
import type { User } from '@/auth/client'
import { Button } from '@/components/ui/button'
import { DEMO, NO_SIGN_IN } from '@/demo'
import { SPACE_PRESETS, loadingSequence, pack, suggestSmallestSpace, validatePlan, type LoadLine, type Placement } from '@/engine'
import { CATALOG, SAMPLE_LOAD } from '@/engine/sample'
import { confirmBox, isDone, loadSession, nextBox, saveSession, SESSION_KEY, startSession, undoLast, type LoadingSession } from '@/loading/session'
import { AccountMenu } from '@/ui/AccountMenu'
import { BillReview } from '@/ui/BillReview'
import { DemoBills } from '@/ui/DemoBills'
import { COLOURS, HEAVY_KG } from '@/ui/colours'
import { LoadScene, type LoadSceneProps } from '@/ui/LoadScene'
import { LoadingGuide } from '@/ui/LoadingGuide'
import { NumberInput } from '@/ui/NumberInput'
import { SceneBoundary } from '@/ui/SceneBoundary'
import { SoftLoadScene } from '@/ui/SoftLoadScene'
import { StatsPanel } from '@/ui/StatsPanel'
import { TextSwap } from '@/ui/TextSwap'
import { Tick } from '@/ui/Tick'
import { Toast, type ToastMessage } from '@/ui/Toast'
import { useCovered } from '@/ui/useCovered'
import { billStatus, movedText } from '@/ui/words'

const SIGN_OUT = NO_SIGN_IN ? 'Exit demo' : 'Sign out'
const READING_MS = 800
const SAMPLE_EXCEL = '/samples/dispatch-bill.xlsx'

export default function App({ user, onSignOut }: { user: User; onSignOut: () => Promise<void> }) {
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
  /** True from building a plan out of a bill until the load is changed by hand. */
  const [built, setBuilt] = useState(false)
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const closeToast = useCallback(() => setToast(null), [])
  const [billError, setBillError] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const [presetId, setPresetId] = useState(session?.spaceId ?? 'tata-ace')
  const [lines, setLines] = useState<LoadLine[]>(session?.lines ?? SAMPLE_LOAD)
  /** What Clear removed, so it can be put back. */
  const [cleared, setCleared] = useState<{ loadName: string; lines: LoadLine[] } | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [leaving, setLeaving] = useState(false)
  const [signOutError, setSignOutError] = useState<string | null>(null)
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
  const status = billStatus(reading ? 'reading' : bill ? 'matching' : built ? 'built' : null, result.valid && plan.unplaced.length === 0)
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
  /** Work that signing out would throw away. Loading progress is normally saved in the browser. */
  const unsaved = session ? !progressSaved : bill !== null || lines !== SAMPLE_LOAD
  const leave = () => void onSignOut().catch((e: Error) => setSignOutError(e.message))
  const startLoading = () => {
    setProgressLost(false)
    updateSession(startSession({ loadName, space, lines, plan: packed }))
  }

  const setQty = (sku: string, quantity: number) => {
    setBuilt(false)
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
    setBuilt(false)
    setReading(name)
    try {
      // At least this long, so a bill that reads at once does not flash its status.
      const [{ lines: billed, warning }] = await Promise.all([getFile().then(readBill), new Promise((r) => setTimeout(r, READING_MS))])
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
    setBuilt(true)
    setCleared(null)
    setBill(null)
    suggest(done.lines)
    if (!saved) setBillError('The plan is ready, but this browser would not save the new products for next time.')
  }

  const clearLoad = () => {
    setCleared({ loadName, lines })
    setBuilt(false)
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

  const { root, open, covered } = useCovered()
  /** True when the browser has no WebGL and the plain-code drawing took over. */
  const [soft, setSoft] = useState(false)
  const scene: LoadSceneProps = {
    space,
    placements: shown,
    catalog: items,
    order,
    visibleCount: session ? Math.min(session.confirmed + 1, order.length) : visible,
    highlightId: session ? current : undefined,
    loadOnTop: result.stats.loadOnTop,
    showNumbers,
    centreOfGravity: session && !isDone(session) ? null : result.stats.centreOfGravity,
    covered,
  }

  return (
    <div ref={root} className="world relative flex h-dvh flex-col">
      {/* The 3D view fills the window, so the glass menu and top bar have something to show. */}
      {/* isolate: the 3D labels set a huge z-index and would show through the menu and the bill table. */}
      <div className="absolute inset-0 isolate">
        <SceneBoundary fallback={<SoftLoadScene {...scene} />} onChange={setSoft}><LoadScene {...scene} /></SceneBoundary>
      </div>
      <header className="glass relative flex items-center gap-3 border-b border-[#c79bff40] px-4 py-2 md:px-5">
        <img src="/logo.svg" alt="" className="size-10 shrink-0" />
        <h1 className="heading text-lg sm:text-xl">StackSense 3D</h1>
        <AccountMenu user={user} onSignOut={() => (unsaved ? setLeaving(true) : leave())} />
      </header>
      {leaving && (
        <div role="group" aria-label={SIGN_OUT} className="flex flex-wrap items-center justify-end gap-3 glass relative px-5 py-3 text-sm">
          <p>{session ? `${SIGN_OUT}? This browser is not saving, so the app will forget which boxes are in.` : `${SIGN_OUT}? The bill and load on this screen will be lost.`}</p>
          <Button variant="outline" autoFocus onClick={() => setLeaving(false)}>Stay</Button>
          <Button variant="destructive" onClick={leave}>{SIGN_OUT}</Button>
        </div>
      )}
      {signOutError && <p className="glass relative px-5 py-2 text-sm text-danger" role="alert">{signOutError}</p>}
      <main className={`pointer-events-none relative grid min-h-0 flex-1 ${session ? 'grid-rows-[30dvh_minmax(0,1fr)]' : 'grid-rows-[42dvh_minmax(0,1fr)]'} md:grid-cols-[380px_minmax(0,1fr)] md:grid-rows-1`}>
        {session ? (
          <LoadingGuide
            session={session}
            space={space}
            saved={progressSaved}
            onConfirm={(id) => updateSession(confirmBox(session, id))}
            onUndo={() => updateSession(undoLast(session))}
            onReplan={(next, moved) => {
              setLines(next.lines)
              updateSession(next)
              setToast((last) => ({ id: (last?.id ?? 0) + 1, title: 'Replanned', detail: movedText(moved) }))
            }}
            onPreview={setPreview}
            onEnd={() => updateSession(null)}
          />
        ) : (
        <aside className="space-y-7 overflow-y-auto glass pointer-events-auto border-[#c79bff40] p-4 max-md:border-t md:border-r md:p-5">
          {progressLost && <p className="text-xs text-danger" role="alert">The saved loading progress was damaged and could not be opened. Please start loading again.</p>}
          <section>
            <div className="mb-2 flex items-center justify-between gap-3">
              <h2 className="heading text-base">Bill</h2>
              <p role="status" className={`flex min-h-5 items-center gap-2 text-sm font-semibold ${status?.state === 'ready' ? 'text-success' : status?.state === 'problem' ? 'text-warning' : 'text-info'}`}>
                {status && (<>
                  {status.state === 'busy' && <span aria-hidden className="busy-dot" />}
                  {status.state === 'ready' && <Tick className="size-4" />}
                  <TextSwap text={status.text} />
                </>)}
              </p>
            </div>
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
            <Button size="xl" variant="secondary" className="w-full" onClick={() => fileInput.current?.click()} disabled={reading !== null || bill !== null}>
              <Upload /> Upload a bill
            </Button>
            <DemoBills disabled={reading !== null || bill !== null} onPick={(url) => void openSample(url)} />
            <p className="mt-2 text-xs text-muted-foreground">
              Upload Excel{DEMO ? ' or CSV' : ', CSV, PDF or a photo'}. No bill with you? Pick a demo bill, or try the{' '}
              <button type="button" className="underline disabled:opacity-50" disabled={reading !== null || bill !== null} onClick={() => void openSample(SAMPLE_EXCEL)}>Excel sample</button>.
            </p>
            {billError && <p className="mt-2 text-xs text-danger" role="alert">{billError}</p>}
          </section>

          <section>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="min-w-0 break-words heading text-base">Load{lines.length > 0 && <span className="font-sans text-sm text-muted-foreground"> {loadName}</span>}</h2>
              <Button size="sm" variant="outline" onClick={clearLoad} disabled={lines.length === 0 || reading !== null || bill !== null}><Trash2 /> Clear</Button>
            </div>
            {lines.length === 0 && (
              <p className="text-xs text-muted-foreground">
                Nothing to load yet. Upload a bill to start.
                {cleared && <>{' '}<button type="button" className="underline" onClick={undoClear}>Undo clear</button></>}
              </p>
            )}
            <table className="w-full text-sm leading-snug">
              <tbody>
                {lines.map((l) => (
                  <tr key={l.item.sku}>
                    <td className="py-1 pr-2">
                      {l.item.name}
                      <span className="ml-1 text-muted-foreground">{l.item.weight} kg</span>
                      {l.item.fragile && <span className="ml-1 text-warning">fragile</span>}
                      {l.item.estimated && <span className="ml-1 text-warning">estimated size</span>}
                    </td>
                    <td className="w-16">
                      <NumberInput
                        max={MAX_BOXES_PER_LINE}
                        value={l.quantity}
                        onValue={(text) => setQty(l.item.sku, Number(text))}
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
              <h2 className="heading text-base">Space</h2>
              <Button size="sm" variant="outline" onClick={() => suggest()} disabled={lines.length === 0}>Suggest smallest</Button>
            </div>
            {note && <p className="mb-2 text-xs text-info">{note}</p>}
            <select
              value={presetId}
              onChange={(e) => { setNote(null); setPresetId(e.target.value) }}
              className="h-10 w-full rounded-md border border-input bg-background px-2 text-sm"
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
            <h2 className="mb-2 heading text-base">Plan</h2>
            <StatsPanel space={space} result={result} placed={plan.placements.length} total={totalBoxes} />
            {plan.unplaced.length > 0 && (
              <p className="mt-2 text-xs text-danger">Did not fit ({plan.unplaced.length}): {plan.unplaced.join(', ')}</p>
            )}
            {plan.placements.length > 0 && (
              <p className={result.valid ? 'mt-3 text-sm text-success' : 'mt-3 text-sm text-danger'}>
                {result.valid ? 'Validator: plan is valid' : 'Validator: plan has errors'}
              </p>
            )}
            <ul className="mt-1 space-y-1 text-xs">
              {result.violations.map((v, i) => (
                <li key={i} className={v.severity === 'error' ? 'text-danger' : 'text-warning'}>
                  {v.severity === 'error' ? 'Error' : 'Warning'}: {v.message}
                </li>
              ))}
            </ul>
            <Button size="xl" className="mt-4 w-full" onClick={startLoading} disabled={!result.valid || plan.placements.length === 0 || reading !== null || bill !== null}>
              <Play /> Start loading
            </Button>
          </section>
        </aside>
        )}

        <div ref={open} className="relative min-h-0 max-md:row-start-1">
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
          <div className="scene-text pointer-events-none absolute inset-x-4 top-3 text-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <Key colour={COLOURS.heavy}>heavy, {HEAVY_KG} kg or more</Key>
              <Key colour={COLOURS.fragile}>fragile</Key>
              <Key colour={COLOURS.normal}>other</Key>
              {current ? <Key colour={COLOURS.highlight}>load this now</Key> : <Key colour="#fff" round>centre of gravity</Key>}
            </div>
            <p className="mt-1 opacity-80 max-md:hidden">Drag to turn, scroll to zoom, point at a box for details.{soft && ' This browser cannot use 3D graphics now, so the picture is simpler.'}</p>
          </div>
          <div role="status" className="pointer-events-none absolute inset-x-3 bottom-14 z-10 flex justify-center">
            {toast && <Toast key={toast.id} message={toast} onDone={closeToast} />}
          </div>
          <div className="scene-text pointer-events-auto absolute inset-x-4 bottom-2 flex min-h-11 items-center gap-4 text-sm">
            {session ? (
              <span className="flex-1"><span className="max-md:hidden">Only the boxes already loaded and the one to load now are shown.</span></span>
            ) : (<>
            <span className="whitespace-nowrap">Loading step {visible} of {order.length}</span>
            <input
              type="range"
              min={0}
              max={order.length}
              value={visible}
              onChange={(e) => setVisible(Number(e.target.value))}
              className="min-w-0 flex-1"
              aria-label="Loading step"
            />
            </>)}
            <label className="flex min-h-11 items-center gap-2 whitespace-nowrap">
              <input type="checkbox" className="size-4" checked={showNumbers} onChange={(e) => setShowNumbers(e.target.checked)} />
              Step numbers
            </label>
          </div>
        </div>
      </main>
    </div>
  )
}

/** One entry of the colour key. */
function Key({ colour, round = false, children }: { colour: string; round?: boolean; children: ReactNode }) {
  return <span className="inline-flex items-center gap-1.5"><span className={`size-2.5 ${round ? 'rounded-full' : ''}`} style={{ background: colour }} />{children}</span>
}
