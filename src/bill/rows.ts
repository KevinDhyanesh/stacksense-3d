import type { BillLine } from './types'

export type Cell = string | number | boolean | Date | null | undefined

const text = (c: Cell) => (c == null ? '' : String(c).replace(/\s+/g, ' ').trim())

const PRODUCT = /\b(descriptions?|particulars?|products?|items?(?! ?(code|no))|goods|materials?|commodit(y|ies)|name)\b/i
const QUANTITY = /\b(qty|quantity|nos|pcs|pieces)\b/i
/** A column that counts cases. "Case Qty" is left out because it often means pieces in a case. */
const CASES = /^((no|number)s?\.? of |total )?(cases?|cartons?|ctns?|box(es)?|bags?)$|^(qty|quantity) ?[([-] ?(cases?|cartons?|ctns?|box(es)?|bags?)\b/i
/** "Pcs per Box", "Case Pack", "Pcs/Case", "Qty in Box": how much one case holds, not how many were sold. */
const PACK_SIZE = /\bper\b|\bin\b|\bpack(ing)?\b|\/ ?(case|box|ctn|carton|bag)|\b(case|box|ctn|carton|bag) ?(qty|quantity|size)\b/i
const PIECES = /\b(pcs|pieces|loose)\b/i
const UNIT = /^(uqc|uom|units?|per|pack(ing)? ?(unit|type)|unit ?(of measure(ment)?|type|name)|(qty|quantity)\.? ?unit)$/i
const CODE = /\b(sku|model|(item|product|material) ?(code|no\.?))\b/i
const NOT_QUANTITY = /\b(rate|price|amount|value|mrp|size|weight)\b|\d/i

/** Rows that are money, not goods. The whole cell has to read like one, so "Colgate Total" stays. */
const CHARGE =
  /^((sub|grand|net|bill|invoice|gross|g\.?)[ -]?)?total\b(?! \w)|^(total|net|taxable) (amount|value|qty|quantity|payable|boxes|cases)\b|^((add|output|input):? ?)?[csiu]t?gst\b|^(gst|tax|cess|vat|tcs|tds)( ?@.*| ?\(?[\d.]+ ?%.*| amount| total)?$|^(freight|loading|unloading|packing|delivery|transport(ation)?|hamali|cartage)( (and|&) \w+)?( charges?)?$|^(less:? ?)?(trade |cash )?discount( ?@.*| ?\d.*)?$|^(round(ed|ing)? ?-?off|r\/off)\b|^amount in words/i

interface Columns {
  product: number
  quantity: number
  unit: number
  code: number
  /** A pieces column beside the cases column, or -1. */
  pieces: number
  /** Unit named by the quantity header itself, e.g. "Cases" or "Qty (Pcs)". */
  headerUnit?: string
  countsCases: boolean
}

function findColumns(row: Cell[]): Columns | null {
  const heads = row.map(text)
  const product = heads.findIndex((h) => PRODUCT.test(h) && !CODE.test(h))
  if (product < 0) return null
  const find = (test: (h: string) => boolean) => heads.findIndex((h, i) => i !== product && !NOT_QUANTITY.test(h) && !UNIT.test(h) && test(h))
  const cases = find((h) => CASES.test(h))
  let quantity = cases
  if (quantity < 0) quantity = find((h) => QUANTITY.test(h) && !PACK_SIZE.test(h))
  if (quantity < 0) quantity = find((h) => QUANTITY.test(h))
  if (quantity < 0) return null
  return {
    product,
    quantity,
    unit: heads.findIndex((h) => UNIT.test(h)),
    code: heads.findIndex((h) => CODE.test(h) && !/hsn|sac/i.test(h)),
    pieces: cases < 0 ? -1 : find((h) => PIECES.test(h) && !PACK_SIZE.test(h)),
    headerUnit: heads[quantity].match(/\b(cases?|cartons?|ctns?|box(es)?|bags?|pcs|pieces|nos|doz(en)?|kgs?|ltrs?)\b/i)?.[0],
    countsCases: cases >= 0,
  }
}

/** Splits "1,200 KGS" into 1200 and "KGS". Anything left over, as in "10+2", makes the quantity doubtful. */
function readQuantity(cell: Cell): { quantity: number; unit?: string; doubt?: string } {
  if (typeof cell === 'number') return { quantity: cell }
  const written = text(cell)
  const m = written.match(/^(-?[\d,]*\.?\d+)\s*([a-z.]*)\s*(.*)$/i)
  if (!m) return { quantity: 0, ...(written && { doubt: `Billed "${written}"` }) }
  return { quantity: Number(m[1].replaceAll(',', '')), unit: m[2] || undefined, ...(m[3] && { doubt: `Billed "${written}"` }) }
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
    // Some bills print "Total" in the serial-number column instead of the product column.
    if (!description || row.slice(0, columns.product + 1).some((c) => CHARGE.test(text(c)))) continue
    const { quantity, unit: inCell, doubt } = readQuantity(row[columns.quantity])
    const inColumn = columns.unit >= 0 ? text(row[columns.unit]) : ''
    const unit = inCell || (columns.countsCases ? columns.headerUnit : inColumn || columns.headerUnit)
    const code = columns.code >= 0 ? text(row[columns.code]) : ''
    const alsoPieces = columns.pieces >= 0 ? readQuantity(row[columns.pieces]).quantity : 0
    lines.push({ description, quantity, ...(unit && { unit }), ...(code && { code }), ...(alsoPieces && { alsoPieces }), ...(doubt && { doubt }) })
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
