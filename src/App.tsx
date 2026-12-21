import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { SPACE_PRESETS, pack, suggestSmallestSpace, validatePlan, type LoadLine } from '@/engine'
import { CATALOG, SAMPLE_LOAD } from '@/engine/sample'
import { COLOURS, HEAVY_KG } from '@/ui/colours'
import { LoadScene } from '@/ui/LoadScene'
import { StatsPanel } from '@/ui/StatsPanel'

export default function App() {
  const [presetId, setPresetId] = useState('tata-ace')
  const [lines, setLines] = useState<LoadLine[]>(SAMPLE_LOAD)
  const [note, setNote] = useState<string | null>(null)
  const [showNumbers, setShowNumbers] = useState(false)
  const space = SPACE_PRESETS.find((p) => p.id === presetId)!

  const plan = useMemo(() => pack(lines, space), [lines, space])
  const result = useMemo(() => validatePlan(plan.placements, CATALOG, space), [plan, space])
  const totalBoxes = lines.reduce((s, l) => s + l.quantity, 0)

  // Step slider: how many boxes (in loading order) to show. Shows all boxes again whenever the plan changes.
  const [step, setStep] = useState<{ plan: typeof plan; n: number } | null>(null)
  const visible = step?.plan === plan ? step.n : plan.order.length
  const setVisible = (n: number) => setStep({ plan, n })

  const setQty = (sku: string, quantity: number) => {
    setNote(null)
    setLines((ls) => ls.map((l) => (l.item.sku === sku ? { ...l, quantity: Math.max(0, Math.min(99, quantity || 0)) } : l)))
  }

  const suggest = () => {
    const s = suggestSmallestSpace(lines, { kind: 'vehicle' })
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
          <p className="text-sm text-muted-foreground">Bill to a safer, space-efficient 3D loading plan. Day 3 build: 118-SKU catalog, packer, validator, 3D view.</p>
        </div>
      </header>
      <main className="grid min-h-0 flex-1 grid-cols-[360px_1fr]">
        <aside className="space-y-6 overflow-y-auto border-r p-4">
          <section>
            <h2 className="mb-2 text-sm font-medium">Load (sample dispatch)</h2>
            <table className="w-full text-xs">
              <tbody>
                {lines.map((l) => (
                  <tr key={l.item.sku}>
                    <td className="py-0.5 pr-2">
                      {l.item.name}
                      <span className="ml-1 text-muted-foreground">{l.item.weight} kg</span>
                      {l.item.fragile && <span className="ml-1 text-amber-600">fragile</span>}
                    </td>
                    <td className="w-14">
                      <input
                        type="number"
                        min={0}
                        max={99}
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
              <Button size="sm" variant="outline" onClick={suggest}>Suggest smallest</Button>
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
            <p className={result.valid ? 'mt-3 text-sm text-green-600' : 'mt-3 text-sm text-red-600'}>
              {result.valid ? 'Validator: plan is valid' : 'Validator: plan has errors'}
            </p>
            <ul className="mt-1 space-y-1 text-xs">
              {result.violations.map((v, i) => (
                <li key={i} className={v.severity === 'error' ? 'text-red-600' : 'text-amber-600'}>
                  {v.severity === 'error' ? 'Error' : 'Warning'}: {v.message}
                </li>
              ))}
            </ul>
          </section>
        </aside>

        <div className="relative min-h-0">
          <LoadScene
            space={space}
            placements={plan.placements}
            catalog={CATALOG}
            order={plan.order}
            visibleCount={visible}
            loadOnTop={result.stats.loadOnTop}
            showNumbers={showNumbers}
            centreOfGravity={result.stats.centreOfGravity}
          />
          <div className="absolute left-3 top-3 rounded-md border bg-white/90 p-2 text-xs shadow-sm">
            <div className="flex items-center gap-3">
              <span><span style={{ color: COLOURS.heavy }}>■</span> heavy (≥ {HEAVY_KG} kg)</span>
              <span><span style={{ color: COLOURS.fragile }}>■</span> fragile</span>
              <span><span style={{ color: COLOURS.normal }}>■</span> other</span>
              <span>● centre of gravity</span>
            </div>
            <div className="mt-1 text-muted-foreground">Drag to rotate, scroll to zoom, hover a box for details.</div>
          </div>
          <div className="absolute inset-x-3 bottom-3 flex items-center gap-3 rounded-md border bg-white/90 px-3 py-2 text-xs shadow-sm">
            <span className="whitespace-nowrap">Loading step {visible} of {plan.order.length}</span>
            <input
              type="range"
              min={0}
              max={plan.order.length}
              value={visible}
              onChange={(e) => setVisible(Number(e.target.value))}
              className="flex-1"
              aria-label="Loading step"
            />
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
