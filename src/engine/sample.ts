import catalogJson from '@/data/catalog.json'
import type { LoadLine } from './packer'
import type { ItemType } from './types'

/**
 * The product catalog (118 SKUs) (docs/catalog.md explains every number and source).
 * Sizes and weights for most SKUs are sourced; fragility, orientation and crush limits are
 * rule-based estimates.
 */
export const CATALOG: ItemType[] = catalogJson as ItemType[]

const bySku = new Map(CATALOG.map((i) => [i.sku, i]))

/** A mixed dispatch for a small distributor: staples, dairy, snacks and two appliances. */
const SAMPLE_QTY: [string, number][] = [
  ['BLK-GRAIN-JUTE50', 4],
  ['BLK-OIL-TIN15L', 4],
  ['DRY-GHEE-1Lx16', 6],
  ['DRY-UHT-1Lx12', 6],
  ['BEV-WATER-1Lx12', 4],
  ['DRY-BUTTER-TBL500x30', 3],
  ['APP-MWO-SOLO23', 2],
  ['FD-COOKIES-150x32', 4],
  ['DRY-SFM-GLASS6x4', 3],
]

export const SAMPLE_LOAD: LoadLine[] = SAMPLE_QTY.map(([sku, quantity]) => {
  const item = bySku.get(sku)
  if (!item) throw new Error(`Sample load uses unknown SKU ${sku}`)
  return { item, quantity }
})
