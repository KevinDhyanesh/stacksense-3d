import { describe, expect, it } from 'vitest'
import { pack, packingOrder, type LoadLine } from './packer'
import { getPreset } from './presets'
import { suggestSmallestSpace } from './suggest'
import { ALL_ORIENTATIONS, UPRIGHT_ORIENTATIONS, type ItemType, type SpacePreset } from './types'
import { validatePlan } from './validator'

const CUBE: SpacePreset = {
  id: 'cube', name: 'test cube', kind: 'vehicle', length: 1000, width: 1000, height: 1000,
  maxPayload: 1000, notes: 'test', verified: true,
}

const box = (sku: string, l: number, w: number, h: number, weight: number, extra: Partial<ItemType> = {}): ItemType => ({
  sku, name: sku, length: l, width: w, height: h, weight, fragile: false, crushLimit: 1000,
  allowedOrientations: [...ALL_ORIENTATIONS], ...extra,
})

const catalogOf = (lines: LoadLine[]) => lines.map((l) => l.item)

describe('packingOrder', () => {
  it('puts heavy boxes first and fragile boxes last', () => {
    const lines: LoadLine[] = [
      { item: box('LIGHT', 100, 100, 100, 1), quantity: 1 },
      { item: box('GLASS', 100, 100, 100, 50, { fragile: true }), quantity: 1 },
      { item: box('HEAVY', 100, 100, 100, 30), quantity: 2 },
    ]
    expect(packingOrder(lines).map((b) => b.id)).toEqual(['HEAVY#1', 'HEAVY#2', 'LIGHT#1', 'GLASS#1'])
  })
})

describe('pack: hand-checked cases', () => {
  it('fills the floor with four quarter-cubes before stacking', () => {
    const lines = [{ item: box('Q', 500, 500, 500, 10), quantity: 4 }]
    const r = pack(lines, CUBE, { centreLoad: false })
    expect(r.unplaced).toEqual([])
    expect(r.placements.every((p) => p.z === 0)).toBe(true)
    expect(validatePlan(r.placements, catalogOf(lines), CUBE).valid).toBe(true)
  })

  it('fits exactly eight half-cubes and no more', () => {
    const lines = [{ item: box('H', 500, 500, 500, 10), quantity: 9 }]
    const r = pack(lines, CUBE)
    expect(r.placements).toHaveLength(8)
    expect(r.unplaced).toEqual(['H#9'])
    expect(validatePlan(r.placements, catalogOf(lines), CUBE).valid).toBe(true)
  })

  it('stops at the payload', () => {
    const lines = [{ item: box('H', 500, 500, 500, 300), quantity: 4 }]
    const r = pack(lines, CUBE) // 1000 kg payload: only 3 x 300 kg fit
    expect(r.placements).toHaveLength(3)
    expect(r.unplaced).toEqual(['H#4'])
  })

  it('puts the fragile box on top of the sturdy one, never under it', () => {
    // Space only 500 wide and long, so the two boxes must stack.
    const narrow = { ...CUBE, length: 500, width: 500 }
    const lines = [
      { item: box('GLASS', 500, 500, 500, 5, { fragile: true, crushLimit: 0 }), quantity: 1 },
      { item: box('SACK', 500, 500, 500, 20), quantity: 1 },
    ]
    const r = pack(lines, narrow)
    const glass = r.placements.find((p) => p.sku === 'GLASS')!
    const sack = r.placements.find((p) => p.sku === 'SACK')!
    expect(sack.z).toBe(0)
    expect(glass.z).toBe(500)
    expect(validatePlan(r.placements, catalogOf(lines), narrow).valid).toBe(true)
  })

  it('respects crush limits: will not stack a second box on a weak one', () => {
    const narrow = { ...CUBE, length: 500, width: 500 }
    const lines = [{ item: box('EGG', 500, 500, 300, 10, { crushLimit: 5 }), quantity: 2 }]
    const r = pack(lines, narrow)
    expect(r.placements).toHaveLength(1)
    expect(r.unplaced).toEqual(['EGG#2'])
  })

  it('keeps upright-only items upright, and turns other items to fit', () => {
    // A 900 x 200 x 200 plank fits a 300-long, 1000-wide space only if turned.
    const space = { ...CUBE, length: 300 }
    const plank = box('PLANK', 900, 200, 200, 5)
    const tall = box('TALL', 900, 200, 200, 5, { allowedOrientations: ['LWH'] }) // only as listed
    const r1 = pack([{ item: plank, quantity: 1 }], space)
    expect(r1.placements).toHaveLength(1)
    const r2 = pack([{ item: tall, quantity: 1 }], space)
    expect(r2.unplaced).toEqual(['TALL#1'])
    const up = box('UP', 200, 200, 900, 5, { allowedOrientations: [...UPRIGHT_ORIENTATIONS] })
    const r3 = pack([{ item: up, quantity: 1 }], { ...CUBE, height: 800 })
    expect(r3.unplaced).toEqual(['UP#1']) // would fit lying down, but must stay upright
  })

  it('centres a small load so the balance check passes', () => {
    const truck = getPreset('truck-14ft')
    const lines = [{ item: box('C', 400, 400, 400, 20), quantity: 3 }]
    const r = pack(lines, truck)
    const v = validatePlan(r.placements, catalogOf(lines), truck)
    expect(v.valid).toBe(true)
    expect(v.violations.filter((x) => x.code.startsWith('UNBALANCED'))).toEqual([])
  })

  it('is deterministic', () => {
    const lines = [
      { item: box('A', 300, 200, 250, 12), quantity: 5 },
      { item: box('B', 450, 300, 200, 7, { fragile: true, crushLimit: 10 }), quantity: 4 },
    ]
    expect(pack(lines, getPreset('tata-ace'))).toEqual(pack(lines, getPreset('tata-ace')))
  })
})

describe('suggestSmallestSpace', () => {
  it('picks the Tata Ace for a small load and a bigger vehicle when the payload needs it', () => {
    const small = [{ item: box('S', 400, 300, 300, 20), quantity: 10 }] // 200 kg
    expect(suggestSmallestSpace(small, { kind: 'vehicle' })!.space.id).toBe('tata-ace')
    const heavy = [{ item: box('S', 400, 300, 300, 100), quantity: 10 }] // 1000 kg > 750 kg
    expect(suggestSmallestSpace(heavy, { kind: 'vehicle' })!.space.id).toBe('bada-dost')
  })

  it('returns null when nothing fits', () => {
    const huge = [{ item: box('X', 20000, 3000, 3000, 10), quantity: 1 }]
    expect(suggestSmallestSpace(huge)).toBeNull()
  })
})
