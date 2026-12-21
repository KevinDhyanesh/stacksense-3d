import type { SpacePreset } from './types'

/**
 * Space presets for the demo.
 *
 * ALL NUMBERS ARE APPROXIMATE AND MARKED verified: false.
 * Before benchmarking, check each preset's inner cargo dimensions and rated payload
 * against the manufacturer's spec sheet (or ISO container data) and set verified: true.
 *
 * Open-deck vehicles have no roof, so `height` is a load-height cap we chose for safe
 * stacking, not a body dimension.
 */
const VEHICLE_BALANCE = { maxLengthOffset: 0.15, maxWidthOffset: 0.1 }

export const SPACE_PRESETS: SpacePreset[] = [
  {
    id: 'tata-ace',
    name: 'Tata Ace (mini truck)',
    kind: 'vehicle',
    length: 2520,
    width: 1490,
    height: 1500,
    maxPayload: 750,
    balance: VEHICLE_BALANCE,
    notes: 'Deck approx 8.2 ft x 4.9 ft; payload about 750 kg per brief. Height is a stacking cap. To verify.',
    verified: false,
  },
  {
    id: 'bada-dost',
    name: 'Bada Dost / Chota Hathi class (1.5 t)',
    kind: 'vehicle',
    length: 2690,
    width: 1640,
    height: 1600,
    maxPayload: 1500,
    balance: VEHICLE_BALANCE,
    notes: 'Deck approx 8.8 ft x 5.4 ft; payload about 1.5 t per brief. Height is a stacking cap. To verify.',
    verified: false,
  },
  {
    id: 'truck-14ft',
    name: '14 ft truck',
    kind: 'vehicle',
    length: 4270,
    width: 2100,
    height: 2100,
    maxPayload: 3500,
    balance: VEHICLE_BALANCE,
    notes: '14 ft x ~6.9 ft body; payload up to about 3.5 t per brief. To verify for the exact model.',
    verified: false,
  },
  {
    id: 'truck-19ft',
    name: '19 ft truck',
    kind: 'vehicle',
    length: 5790,
    width: 2290,
    height: 2290,
    maxPayload: 7000,
    balance: VEHICLE_BALANCE,
    notes: '19 ft x ~7.5 ft body; payload assumed about 7 t (not in brief). To verify for the exact model.',
    verified: false,
  },
  {
    id: 'pallet-standard',
    name: 'Standard pallet (1200 x 1000)',
    kind: 'pallet',
    length: 1200,
    width: 1000,
    height: 1500,
    maxPayload: 1000,
    balance: { maxLengthOffset: 0.1, maxWidthOffset: 0.1 },
    notes: '1200 x 1000 mm base; height cap 1.5 m above the deck; 1 t load assumed. No walls, so no overhang (bounds check). To verify.',
    verified: false,
  },
  {
    id: 'container-20ft',
    name: '20 ft container',
    kind: 'container',
    length: 5898,
    width: 2352,
    height: 2393,
    maxPayload: 28200,
    balance: { maxLengthOffset: 0.1, maxWidthOffset: 0.1 },
    notes: 'Typical ISO 20 ft dry inner dimensions and max payload. Door at x = length. To verify.',
    verified: false,
  },
  {
    id: 'container-40ft',
    name: '40 ft container',
    kind: 'container',
    length: 12032,
    width: 2352,
    height: 2393,
    maxPayload: 26700,
    balance: { maxLengthOffset: 0.1, maxWidthOffset: 0.1 },
    notes: 'Typical ISO 40 ft dry inner dimensions and max payload. Door at x = length. To verify.',
    verified: false,
  },
]

export function getPreset(id: string): SpacePreset {
  const preset = SPACE_PRESETS.find((p) => p.id === id)
  if (!preset) throw new Error(`Unknown space preset: ${id}`)
  return preset
}
