import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { SPACE_PRESETS, pack, suggestSmallestSpace, validatePlan, type LoadLine } from '@/engine'
import { SAMPLE_CATALOG, SAMPLE_LOAD } from '@/engine/sample'
import { LoadScene } from '@/ui/LoadScene'

export default function App() {
  const [presetId, setPresetId] = useState('tata-ace')
  const [lines, setLines] = useState<LoadLine[]>(SAMPLE_LOAD)
  const [note, setNote] = useState<string | null>(null)
  const space = SPACE_PRESETS.find((p) => p.id === presetId)!
  const catalog = SAMPLE_CATALOG

  const plan = useMemo(() => pack(lines, space), [lines, space])
  const result = useMemo(() => validatePlan(plan.placements, catalog, space), [plan, catalog, space])
  const totalBoxes = lines.reduce((s, l) => s + l.quantity, 0)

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
      <header className="border-b px-6 py-3">
        <h1 className="text-lg font-semibold">StackSense 3D</h1>
        <p className="text-sm text-muted-foreground">Bill to a safer, space-efficient 3D loading plan. Day 2 build: packer + validator, sample load.</p>
      </header>
      <main className="grid min-h-0 flex-1 grid-cols-[340px_1fr]">
        <aside className="space-y-6 overflow-y-auto border-r p-4">
          <section>
            <h2 className="mb-2 text-sm font-medium">Load (sample)</h2>
            <table className="w-full text-xs">
              <tbody>
                {lines.map((l) => (
                  <tr key={l.item.sku}>
                    <td className="py-0.5 pr-2">
                      {l.item.name}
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
            <div className="flex flex-col gap-1">
              {SPACE_PRESETS.map((p) => (
                <Button key={p.id} size="sm" variant={p.id === presetId ? 'default' : 'ghost'} className="justify-start" onClick={() => { setNote(null); setPresetId(p.id) }}>
                  {p.name}
                </Button>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {space.length} × {space.width} × {space.height} mm, payload {space.maxPayload} kg
              {!space.verified && ' (approximate, to verify)'}
            </p>
          </section>
          <section>
            <h2 className="mb-2 text-sm font-medium">Plan</h2>
            <p className="text-xs">
              {plan.placements.length} of {totalBoxes} boxes placed, {result.stats.totalWeight} kg of {space.maxPayload} kg,{' '}
              {(result.stats.volumeUtilisation * 100).toFixed(1)}% of volume used
            </p>
            {plan.unplaced.length > 0 && (
              <p className="mt-1 text-xs text-red-600">Did not fit: {plan.unplaced.join(', ')}</p>
            )}
            <p className={result.valid ? 'mt-2 text-sm text-green-600' : 'mt-2 text-sm text-red-600'}>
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
          <section className="text-xs text-muted-foreground">
            <span className="text-red-600">■</span> heavy <span className="text-amber-500">■</span> fragile <span className="text-blue-500">■</span> other
          </section>
        </aside>
        <div className="min-h-0">
          <LoadScene space={space} placements={plan.placements} catalog={catalog} />
        </div>
      </main>
    </div>
  )
}
