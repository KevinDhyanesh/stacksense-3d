import type { ItemType } from '@/engine'
import type { BillLine } from './types'

export interface BoxCount {
  boxes: number
  /** False when the loader has to look at the count. */
  sure: boolean
  /** How the count came about, when it is not simply the billed quantity. */
  note?: string
}

/** What one carton holds, read from the catalog's case pack, e.g. "30 x 500 g" is 30 pieces and 15,000 g. */
function contents(item: ItemType): { pieces?: number; grams?: number; ml?: number } {
  const pack = item.meta?.casePack ?? ''
  const m = pack.match(/^(\d+) x ([\d.]+) (kg|g|L|ml)\b/)
  if (m) {
    const amount = Number(m[1]) * Number(m[2]) * (m[3] === 'kg' || m[3] === 'L' ? 1000 : 1)
    return { pieces: Number(m[1]), ...(m[3] === 'kg' || m[3] === 'g' ? { grams: amount } : { ml: amount }) }
  }
  const count = pack.match(/^(\d+) (unit|glass)/)
  return count ? { pieces: Number(count[1]) } : {}
}

const BOX = /^(c(ar)?t(o)?ns?|cases?|cs|box(es)?|bx)$/
const PIECE = /^(pcs?|pieces?|pkts?|packets?|btls?|bottles?|jars?|pouch(es)?|cups?|units?|ea|each)$/
/** Could be the whole box or something inside it, as in 24 tins of a 12-tin case. */
const EITHER = /^(|nos?|numbers?|qty|bags?|tins?|crates?|trays?)$/
const GRAMS: Record<string, number> = { kg: 1000, kgs: 1000, kilogram: 1000, kilograms: 1000, g: 1, gm: 1, gms: 1, qtl: 100_000, qtls: 100_000, quintal: 100_000, quintals: 100_000, mt: 1_000_000, ton: 1_000_000, tons: 1_000_000, tonne: 1_000_000 }
const ML: Record<string, number> = { l: 1000, lt: 1000, ltr: 1000, ltrs: 1000, litre: 1000, litres: 1000, ml: 1 }

export const isBoxUnit = (unit = '') => BOX.test(unit.toLowerCase().replace(/[^a-z]/g, ''))

/** Converts the billed quantity into a number of catalog cartons. */
export function boxesFor(line: BillLine, item: ItemType): BoxCount {
  const count = countBoxes(line, item)
  if (line.doubt) return { ...count, sure: false, note: line.doubt }
  const pieces = contents(item).pieces
  if (line.alsoPieces && line.alsoPieces !== count.boxes * (pieces ?? 0)) return { ...count, sure: false, note: `Also billed: ${line.alsoPieces} pieces` }
  return count
}

function countBoxes(line: BillLine, item: ItemType): BoxCount {
  const { quantity } = line
  const billed = `${quantity} ${line.unit ?? ''}`.trim()
  if (!(quantity > 0)) return { boxes: 0, sure: false, note: 'No quantity on the bill' }
  const unit = (line.unit ?? '').toLowerCase().replace(/[^a-z]/g, '')
  const whole: BoxCount = { boxes: Math.ceil(quantity), sure: Number.isInteger(quantity), ...(!Number.isInteger(quantity) && { note: `Billed ${billed}` }) }
  if (BOX.test(unit)) return whole

  const holds = contents(item)
  const share = (total: number, perBox: number): BoxCount => {
    // Rounding keeps 0.1 + 0.2 style errors from adding a box.
    const exact = Math.round((total / perBox) * 1e6) / 1e6
    const boxes = Math.ceil(exact)
    const part = boxes !== exact
    if (!part && perBox === 1) return { boxes, sure: true }
    return { boxes, sure: !part, note: `${billed} ÷ ${item.meta?.casePack}${part ? ', last box part full' : ''}` }
  }
  // Products added from a bill have no case pack: the loader already settled that one piece is one box.
  if (EITHER.test(unit)) return holds.pieces === 1 || !item.meta?.casePack ? whole : { ...whole, sure: false, note: `Billed ${billed}${unit ? '' : ' with no unit'}: boxes or pieces?` }
  if (PIECE.test(unit) && holds.pieces) return share(quantity, holds.pieces)
  if (/^doz(en|ens)?$/.test(unit) && holds.pieces) return share(quantity * 12, holds.pieces)
  if (GRAMS[unit] && holds.grams) return share(quantity * GRAMS[unit], holds.grams)
  if (ML[unit] && holds.ml) return share(quantity * ML[unit], holds.ml)
  return { ...whole, sure: false, note: `Billed ${billed}: how many boxes?` }
}
