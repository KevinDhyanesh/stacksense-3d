import { Check, Pencil, Trash2 } from 'lucide-react'
import { useMemo } from 'react'
import { Button } from '@/components/ui/button'
import {
  chooseProduct, confirmRow, editDraft, editSavedItem, MAX_BOXES_PER_LINE, MAX_TOTAL_BOXES, rowProblem, setBoxes, startNewProduct, totalBoxes,
  type ReviewRow,
} from '@/bill/review'
import type { ItemType } from '@/engine'

const NEW = '__new__'
const SIZES = [['length', 'L', 'mm'], ['width', 'W', 'mm'], ['height', 'H', 'mm'], ['weight', 'Weight', 'kg']] as const

export interface BillReviewProps {
  billName: string
  rows: ReviewRow[]
  catalog: ItemType[]
  /** Something about the file the loader has to know, e.g. a sheet that was not read. */
  warning?: string
  /** Shown while the AI is estimating sizes, or when it could not. */
  notice: string | null
  onChange: (update: (rows: ReviewRow[]) => ReviewRow[]) => void
  /** Called after a line is switched to a new product, so its size can be estimated. */
  onNewProduct: (row: ReviewRow) => void
  onBuild: () => void
  onCancel: () => void
}

function ProductSelect({ row, catalog, onPick }: { row: ReviewRow; catalog: ItemType[]; onPick: (sku: string) => void }) {
  const groups = useMemo(() => {
    const byCategory = new Map<string, ItemType[]>()
    for (const i of catalog) {
      const c = i.meta?.category ?? 'Other'
      byCategory.set(c, [...(byCategory.get(c) ?? []), i])
    }
    return [...byCategory].sort(([a], [b]) => a.localeCompare(b))
  }, [catalog])
  return (
    <select
      value={row.item?.sku ?? NEW}
      onChange={(e) => onPick(e.target.value)}
      className="w-full rounded border border-input bg-background px-1 py-1"
      aria-label={`Product for ${row.line.description}`}
    >
      <option value={NEW}>New product (not in the catalog)</option>
      {groups.map(([category, items]) => (
        <optgroup key={category} label={category}>
          {items.map((i) => <option key={i.sku} value={i.sku}>{i.name}{i.meta?.brand ? ` (${i.meta.brand})` : ''}</option>)}
        </optgroup>
      ))}
    </select>
  )
}

/** Table where the loader checks what was read from the bill before the plan is built. */
export function BillReview({ billName, rows, catalog, warning, notice, onChange, onNewProduct, onBuild, onCancel }: BillReviewProps) {
  const update = (id: number, change: (row: ReviewRow) => ReviewRow) => onChange((all) => all.map((r) => (r.id === id ? change(r) : r)))
  const open = rows.filter((r) => rowProblem(r) !== null).length
  const total = totalBoxes(rows)
  const tooMany = total > MAX_TOTAL_BOXES

  const pick = (row: ReviewRow, sku: string) => {
    const item = catalog.find((i) => i.sku === sku)
    if (item) return update(row.id, (r) => chooseProduct(r, item))
    update(row.id, startNewProduct)
    onNewProduct(row)
  }

  return (
    <section className="absolute inset-0 z-20 flex flex-col bg-background max-md:fixed max-md:z-40" aria-label="Check the bill">
      <div className="border-b px-6 py-4">
        <h2 className="font-display text-lg">Check the bill</h2>
        <p className="text-sm text-muted-foreground">
          {billName}: {rows.length} {rows.length === 1 ? 'line' : 'lines'}, {total} boxes.{' '}
          {open > 0 ? `${open} ${open === 1 ? 'needs' : 'need'} your check.` : 'Everything is ready.'}
        </p>
        {warning && <p className="mt-1 text-sm text-warning">{warning}</p>}
        {notice && <p className="mt-1 text-sm text-info" role="status">{notice}</p>}
      </div>

      <div className="min-h-0 flex-1 overflow-auto px-6 py-3">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr>
              <th className="w-[28%] py-2 pr-4 font-medium">On the bill</th>
              <th className="py-2 pr-4 font-medium">Product</th>
              <th className="w-20 py-2 pr-4 font-medium">Boxes</th>
              <th className="w-56 py-2 font-medium">Check</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const problem = rowProblem(row)
              const { draft, item } = row
              const canConfirm = problem !== null && rowProblem(confirmRow(row)) === null
              return (
                <tr key={row.id} className={`border-t align-top ${problem ? 'bg-warning/10' : ''}`}>
                  <td className="py-2 pl-2 pr-4">
                    {row.line.description}
                    <div className="text-xs text-muted-foreground">{row.line.quantity} {row.line.unit}</div>
                  </td>
                  <td className="space-y-1 py-2 pr-4 text-xs">
                    <ProductSelect row={row} catalog={catalog} onPick={(sku) => pick(row, sku)} />
                    {item && (
                      <div className="text-muted-foreground">
                        {item.length} × {item.width} × {item.height} mm, {item.weight} kg{item.fragile && ', fragile'}
                        {item.estimated && <span className="text-warning">, estimated size</span>}
                        {item.sku.startsWith('USR-') && (
                          <button type="button" className="ml-2 inline-flex items-center gap-1 underline" onClick={() => update(row.id, editSavedItem)}>
                            <Pencil className="size-3" /> Correct size
                          </button>
                        )}
                      </div>
                    )}
                    {draft && (
                      <div className="flex flex-wrap items-end gap-2">
                        {SIZES.map(([key, label, unit]) => (
                          <label key={key} className="text-muted-foreground">
                            {label} ({unit})
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={draft[key] ?? ''}
                              onChange={(e) => update(row.id, (r) => editDraft(r, { [key]: e.target.value === '' ? undefined : Number(e.target.value) }))}
                              className="block w-20 rounded border border-input bg-background px-1 py-0.5 text-right text-foreground"
                              aria-label={`${label} of ${row.line.description} in ${unit}`}
                            />
                          </label>
                        ))}
                        <label className="flex items-center gap-1 pb-1">
                          <input type="checkbox" checked={draft.fragile} onChange={(e) => update(row.id, (r) => editDraft(r, { fragile: e.target.checked }))} />
                          Fragile
                        </label>
                      </div>
                    )}
                  </td>
                  <td className="py-2 pr-4">
                    <input
                      type="number"
                      min={1}
                      max={MAX_BOXES_PER_LINE}
                      value={row.boxes || ''}
                      onChange={(e) => update(row.id, (r) => setBoxes(r, Number(e.target.value)))}
                      className="w-16 rounded border border-input bg-background px-1 py-0.5 text-right"
                      aria-label={`Boxes of ${row.line.description}`}
                    />
                  </td>
                  <td className="py-2 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <p className={problem ? 'text-warning' : 'text-success'}>{problem ?? 'Ready'}</p>
                        {row.note && <p className="text-muted-foreground">{row.note}</p>}
                        {canConfirm && (
                          <Button size="sm" variant="outline" onClick={() => update(row.id, confirmRow)} aria-label={`Confirm ${row.line.description}`}>
                            <Check /> Yes, use this
                          </Button>
                        )}
                      </div>
                      <Button size="icon" variant="ghost" className="size-7" onClick={() => onChange((all) => all.filter((r) => r.id !== row.id))} aria-label={`Remove ${row.line.description}`}>
                        <Trash2 />
                      </Button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-end gap-3 border-t px-6 py-3">
        {tooMany && <p className="mr-auto text-sm text-danger">That is over {MAX_TOTAL_BOXES} boxes. Split the bill into smaller loads.</p>}
        <Button variant="outline" onClick={onCancel}>Cancel</Button>
        <Button onClick={onBuild} disabled={open > 0 || rows.length === 0 || tooMany}>Build loading plan</Button>
      </div>
    </section>
  )
}
