import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { SPACE_PRESETS, validatePlan } from '@/engine'
import { SAMPLE_CATALOG, SAMPLE_PLAN } from '@/engine/sample'
import { LoadScene } from '@/ui/LoadScene'

export default function App() {
  const [presetId, setPresetId] = useState('tata-ace')
  const space = SPACE_PRESETS.find((p) => p.id === presetId)!
  const result = useMemo(() => validatePlan(SAMPLE_PLAN, SAMPLE_CATALOG, space), [space])

  return (
    <div className="flex h-screen flex-col">
      <header className="border-b px-6 py-3">
        <h1 className="text-lg font-semibold">StackSense 3D</h1>
        <p className="text-sm text-muted-foreground">Bill to a safer, space-efficient 3D loading plan. Setup build: sample plan, validator on.</p>
      </header>
      <main className="grid min-h-0 flex-1 grid-cols-[320px_1fr]">
        <aside className="space-y-6 overflow-y-auto border-r p-4">
          <section>
            <h2 className="mb-2 text-sm font-medium">Space</h2>
            <div className="flex flex-col gap-1">
              {SPACE_PRESETS.map((p) => (
                <Button key={p.id} variant={p.id === presetId ? 'default' : 'ghost'} className="justify-start" onClick={() => setPresetId(p.id)}>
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
            <h2 className="mb-2 text-sm font-medium">Validator</h2>
            <p className={result.valid ? 'text-sm text-green-600' : 'text-sm text-red-600'}>
              {result.valid ? 'Plan is valid' : 'Plan has errors'}
            </p>
            <p className="text-xs text-muted-foreground">
              {result.stats.totalWeight} kg loaded, {(result.stats.volumeUtilisation * 100).toFixed(1)}% of volume used
            </p>
            <ul className="mt-2 space-y-1 text-xs">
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
          <LoadScene space={space} placements={SAMPLE_PLAN} catalog={SAMPLE_CATALOG} />
        </div>
      </main>
    </div>
  )
}
