import type { LoadLine } from './packer'
import { ALL_ORIENTATIONS, UPRIGHT_ORIENTATIONS, type ItemType } from './types'

/**
 * A small sample catalog for a kirana-style dispatch. Dimensions and weights are rough,
 * made-up demo values, not measured products.
 */
export const SAMPLE_CATALOG: ItemType[] = [
  { sku: 'RICE-25', name: 'Rice bag 25 kg', length: 700, width: 450, height: 200, weight: 25, fragile: false, crushLimit: 150, allowedOrientations: [...ALL_ORIENTATIONS] },
  { sku: 'ATTA-10', name: 'Atta bag 10 kg', length: 500, width: 330, height: 130, weight: 10, fragile: false, crushLimit: 80, allowedOrientations: [...ALL_ORIENTATIONS] },
  { sku: 'OIL-15L', name: 'Cooking oil tin 15 L', length: 240, width: 240, height: 340, weight: 15, fragile: false, crushLimit: 60, allowedOrientations: [...UPRIGHT_ORIENTATIONS] },
  { sku: 'BISC-CTN', name: 'Biscuit carton', length: 450, width: 300, height: 300, weight: 6, fragile: false, crushLimit: 25, allowedOrientations: [...UPRIGHT_ORIENTATIONS] },
  { sku: 'GLASS-6', name: 'Glassware carton (6)', length: 400, width: 300, height: 300, weight: 6, fragile: true, crushLimit: 8, allowedOrientations: [...UPRIGHT_ORIENTATIONS] },
]

const qty: Record<string, number> = { 'RICE-25': 8, 'ATTA-10': 10, 'OIL-15L': 6, 'BISC-CTN': 8, 'GLASS-6': 4 }
export const SAMPLE_LOAD: LoadLine[] = SAMPLE_CATALOG.map((item) => ({ item, quantity: qty[item.sku] }))
