import type { BillLine } from './types'

export type Cell = string | number | boolean | Date | null | undefined

const text = (c: Cell) => (c == null ? '' : String(c).replace(/\s+/g, ' ').trim())

const PRODUCT = /\b(description|particulars?|product|item(?! ?(code|no))|goods|material|commodity)\b/i
const QUANTITY = /\b(qty|quantity|nos|pcs|pieces)\b/i
const CASES = /\b(cases?|cartons?|ctns?|box(es)?|bags?)\b/i
const UNIT = /^(unit|uom|units|per|pack(ing)? ?unit)$/i
const CODE = /\b(sku|(item|product|material) ?(code|no\.?))\b/i
const NOT_QUANTITY = /\b(rate|price|amount|value|mrp|size|weight)\b/i

/** Rows that are money, not goods. The whole cell has to read like one, so "Colgate Total" stays. */
const CHARGE =
  /^((sub|grand|net|bill|invoice)[ -]?)?total\b(?! \w)|^(total|net|taxable) (amount|value|qty|quantity|payable|boxes|cases)\b|^(add:? ?)?[csiu]t?gst\b|^(gst|tax|cess|vat)\b|^(freight|loading|unloading|packing|delivery|transport(ation)?)( (and|&) \w+)?( charges?)?$|^(less:? ?)?(trade |cash )?discount( ?@.*| ?\d.*)?$|^round(ed|ing)? ?off$|^amount in words/i

interface Columns {
  product: number
  quantity: number
  unit: number
  code: number
  /** Unit named by the quantity header itself, e.g. "Cases" or "Qty (Pcs)". */
  headerUnit?: string
}

function findColumns(row: Cell[]): Columns | null {
  const heads = row.map(text)
  const product = heads.findIndex((h) => PRODUCT.test(h) && !CODE.test(h))
  if (product < 0) return null
  const usable = (h: string, i: number) => i !== product && !NOT_QUANTITY.test(h)
  let quantity = heads.findIndex((h, i) => usable(h, i) && CASES.test(h))
  if (quantity < 0) quantity = heads.findIndex((h, i) => usable(h, i) && QUANTITY.test(h))
  if (quantity < 0) return null
  const headerUnit = heads[quantity].match(CASES)?.[0] ?? heads[quantity].match(/\b(pcs|pieces|nos|kgs?|ltrs?)\b/i)?.[0]
  return {
    product,
    quantity,
    unit: heads.findIndex((h) => UNIT.test(h)),
    code: heads.findIndex((h) => CODE.test(h) && !/hsn|sac/i.test(h)),
    headerUnit,
  }
}

/** Splits "1,200 KGS" into 1200 and "KGS". */
function readQuantity(cell: Cell): { quantity: number; unit?: string } {
  if (typeof cell === 'number') return { quantity: cell }
  const m = text(cell).match(/^(-?[\d,]*\.?\d+)\s*([a-z.]*)/i)
  if (!m) return { quantity: 0 }
  return { quantity: Number(m[1].replaceAll(',', '')), unit: m[2] || undefined }
}

/**
 * Turns the raw rows of a bill sheet into goods lines. Finds the header row by its column names,
 * so title rows above it are fine, and skips tax, freight and total rows. Returns [] when no row
 * names both a product and a quantity.
 */
export function rowsToBillLines(rows: Cell[][]): BillLine[] {
  let columns: Columns | null = null
  let start = 0
  for (; start < rows.length && !columns; start++) columns = findColumns(rows[start])
  if (!columns) return []

  const lines: BillLine[] = []
  for (const row of rows.slice(start)) {
    const description = text(row[columns.product])
    // Some bills print "Total" in the serial-number column instead.
    if (!description || row.some((c) => CHARGE.test(text(c)))) continue
    const { quantity, unit: inCell } = readQuantity(row[columns.quantity])
    const unit = inCell || columns.headerUnit || (columns.unit >= 0 ? text(row[columns.unit]) : '')
    const code = columns.code >= 0 ? text(row[columns.code]) : ''
    lines.push({ description, quantity, ...(unit && { unit }), ...(code && { code }) })
  }
  return lines
}

/** Small CSV reader: quoted cells, doubled quotes, commas and line breaks inside quotes. */
export function parseCsv(source: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const s = source.replace(/^\uFEFF/, '')
  const endRow = () => {
    row.push(cell)
    if (row.some((c) => c !== '')) rows.push(row)
    row = []
    cell = ''
  }
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (quoted) {
      if (ch !== '"') cell += ch
      else if (s[i + 1] === '"') { cell += '"'; i++ }
      else quoted = false
    } else if (ch === '"') quoted = true
    else if (ch === ',') { row.push(cell); cell = '' }
    else if (ch === '\n') endRow()
    else if (ch !== '\r') cell += ch
  }
  endRow()
  return rows
}
