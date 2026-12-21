import { ALL_ORIENTATIONS, UPRIGHT_ORIENTATIONS, type ItemType, type Placement } from './types'

/** A tiny sample catalog and hand-placed plan, used by the UI until the packer exists. */
export const SAMPLE_CATALOG: ItemType[] = [
  { sku: 'RICE-25', name: 'Rice bag 25 kg', length: 700, width: 450, height: 200, weight: 25, fragile: false, crushLimit: 150, allowedOrientations: [...ALL_ORIENTATIONS] },
  { sku: 'OIL-15L', name: 'Cooking oil tin 15 L', length: 240, width: 240, height: 340, weight: 15, fragile: false, crushLimit: 60, allowedOrientations: [...UPRIGHT_ORIENTATIONS] },
  { sku: 'GLASS-6', name: 'Glassware carton (6)', length: 400, width: 300, height: 300, weight: 6, fragile: true, crushLimit: 8, allowedOrientations: [...UPRIGHT_ORIENTATIONS] },
]

export const SAMPLE_PLAN: Placement[] = [
  { id: 'RICE-25#1', sku: 'RICE-25', x: 0, y: 0, z: 0, orientation: 'LWH' },
  { id: 'RICE-25#2', sku: 'RICE-25', x: 0, y: 450, z: 0, orientation: 'LWH' },
  { id: 'RICE-25#3', sku: 'RICE-25', x: 0, y: 0, z: 200, orientation: 'LWH' },
  { id: 'OIL-15L#1', sku: 'OIL-15L', x: 700, y: 0, z: 0, orientation: 'LWH' },
  { id: 'OIL-15L#2', sku: 'OIL-15L', x: 700, y: 240, z: 0, orientation: 'LWH' },
  { id: 'GLASS-6#1', sku: 'GLASS-6', x: 0, y: 450, z: 200, orientation: 'LWH' },
]
