import type { ItemType, LoadLine } from '@/engine'
import { boxesFor } from './boxes'
import { aliasKey, createMatcher, type Aliases } from './match'
import { isUsableBox, makeItem, type CatalogStore } from './store'
import type { BillLine, BoxEstimate } from './types'

export const MAX_BOXES_PER_LINE = 999

/** Size and weight of a product being added. Numbers are missing until the AI or the loader fills them. */
export interface Draft extends Partial<Omit<BoxEstimate, 'fragile'>> {
  name: string
  fragile: boolean
  source: 'typed' | 'ai'
  /** Set when correcting a product that is already saved. */
  sku?: string
}

/** One line of the review table. Either `item` (a catalog product) or `draft` (a new one) is set. */
export interface ReviewRow {
  id: number
  line: BillLine
  item: ItemType | null
  draft: Draft | null
  boxes: number
  note?: string
  productSure: boolean
  boxesSure: boolean
  /** The loader chose or confirmed the product, so the wording is worth remembering. */
  decided: boolean
}

const newDraft = (line: BillLine): Draft => ({ name: line.description, fragile: false, source: 'typed' })
const withoutProduct = (line: BillLine) => ({ item: null, draft: newDraft(line), boxes: Math.max(0, Math.ceil(line.quantity)), note: undefined, productSure: false, boxesSure: Number.isInteger(line.quantity) && line.quantity > 0 && !line.unit?.match(/^(kg|g|l|ml|pc|piece|no|doz|qtl|quintal|mt|ton)/i) })

/** Matches every bill line and works out the boxes. The same wording in the same unit is added up first. */
export function buildRows(lines: BillLine[], catalog: ItemType[], aliases: Aliases): ReviewRow[] {
  const merged = new Map<string, BillLine>()
  for (const line of lines) {
    const key = [aliasKey(line.description), line.unit?.toLowerCase(), line.code?.toLowerCase()].join('|')
    const same = merged.get(key)
    merged.set(key, same ? { ...same, quantity: same.quantity + line.quantity } : line)
  }
  const match = createMatcher(catalog, aliases)
  return [...merged.values()].map((line, id) => {
    const { item, status } = match(line)
    if (!item) return { id, line, decided: false, ...withoutProduct(line), note: line.unit ? `Billed ${line.quantity} ${line.unit}` : undefined }
    const { boxes, sure, note } = boxesFor(line, item)
    return { id, line, item, draft: null, boxes, note, productSure: status === 'matched', boxesSure: sure, decided: false }
  })
}

/** What the loader still has to settle on this line, or null when it is ready. */
export function rowProblem(row: ReviewRow): string | null {
  if (row.draft && !isUsableBox(row.draft)) return 'New product: enter its box size and weight'
  if (!Number.isInteger(row.boxes) || row.boxes < 1 || row.boxes > MAX_BOXES_PER_LINE) return `Enter the number of boxes (1 to ${MAX_BOXES_PER_LINE})`
  if (!row.productSure) {
    if (!row.draft) return 'Is this the right product?'
    return row.draft.source === 'ai' ? 'AI estimate: check the size and weight' : 'New product: confirm its size and weight'
  }
  if (!row.boxesSure) return 'Is this the right number of boxes?'
  return null
}

export const confirmRow = (row: ReviewRow): ReviewRow => ({ ...row, productSure: true, boxesSure: true, decided: row.decided || !row.productSure })

export const setBoxes = (row: ReviewRow, boxes: number): ReviewRow => ({ ...row, boxes, boxesSure: true })

export function chooseProduct(row: ReviewRow, item: ItemType): ReviewRow {
  const { boxes, sure, note } = boxesFor(row.line, item)
  return { ...row, item, draft: null, boxes, note, productSure: true, boxesSure: sure, decided: true }
}

export const startNewProduct = (row: ReviewRow): ReviewRow => ({ ...row, ...withoutProduct(row.line), note: row.note, decided: true })

/** Opens a saved product for correction. */
export function editSavedItem(row: ReviewRow): ReviewRow {
  if (!row.item) return row
  const { sku, name, length, width, height, weight, fragile, estimated } = row.item
  return { ...row, item: null, draft: { sku, name, length, width, height, weight, fragile, source: estimated ? 'ai' : 'typed' }, productSure: false }
}

export function editDraft(row: ReviewRow, change: Partial<Omit<Draft, 'source' | 'sku'>>): ReviewRow {
  if (!row.draft) return row
  // A corrected number means somebody looked at the box. A new name or fragile tick does not.
  const measured = ['length', 'width', 'height', 'weight'].some((k) => k in change)
  return { ...row, draft: { ...row.draft, ...change, ...(measured && { source: 'typed' as const }) }, productSure: false }
}

/** True for a new product with no size yet, so the AI can be asked for one. */
export const needsEstimate = ({ draft: d }: ReviewRow) => d !== null && [d.length, d.width, d.height, d.weight].every((v) => v === undefined)

/** Fills in AI estimates by bill wording, leaving alone anything the loader has started to type. */
export function applyEstimates(rows: ReviewRow[], estimates: Record<string, BoxEstimate>): ReviewRow[] {
  return rows.map((row) => {
    const estimate = estimates[row.line.description]
    return estimate && needsEstimate(row) ? { ...row, draft: { ...row.draft!, ...estimate, source: 'ai' } } : row
  })
}

/**
 * Turns a fully decided review into load lines for the packer, plus the catalog additions to save.
 * Throws if any line is still undecided, so a doubtful item can never slip into a plan.
 */
export function finishReview(rows: ReviewRow[], store: CatalogStore, baseCatalog: ItemType[]): { lines: LoadLine[]; store: CatalogStore } {
  if (rows.some((r) => rowProblem(r) !== null)) throw new Error('Some bill lines still need a decision')
  const items = [...store.items]
  const aliases = { ...store.aliases }
  const quantities = new Map<string, LoadLine>()

  for (const row of rows) {
    let item = row.item
    if (row.draft) {
      const { name, length, width, height, weight, fragile, source, sku } = row.draft
      const box = { name, length: length!, width: width!, height: height!, weight: weight!, fragile }
      const from = source === 'ai' ? 'ai-estimate' : 'measured'
      // The same new product on a second line (billed in another unit) is the same item, not a second one.
      const twin = sku ? undefined : items.find((i) => i.name === name && i.length === length && i.width === width && i.height === height && i.weight === weight && i.fragile === fragile)
      item = twin ?? makeItem(box, from, [...baseCatalog, ...items].map((i) => i.sku), sku)
      const at = items.findIndex((i) => i.sku === item!.sku)
      if (at < 0) items.push(item)
      else if (!twin) items[at] = item
    }
    if (row.draft || row.decided) aliases[aliasKey(row.line.description)] = item!.sku
    const line = quantities.get(item!.sku)
    quantities.set(item!.sku, { item: item!, quantity: (line?.quantity ?? 0) + row.boxes })
  }
  // A size corrected on one line applies to every line of that product.
  const latest = new Map(items.map((i) => [i.sku, i]))
  return { lines: [...quantities.values()].map((l) => ({ ...l, item: latest.get(l.item.sku) ?? l.item })), store: { items, aliases } }
}

/** Above this the packer takes several seconds, and no preset vehicle holds that many boxes anyway. */
export const MAX_TOTAL_BOXES = 1000
export const totalBoxes = (rows: ReviewRow[]) => rows.reduce((sum, r) => sum + (Number.isFinite(r.boxes) ? r.boxes : 0), 0)
