import { describe, expect, it } from 'vitest'
import { ALL_ORIENTATIONS, UPRIGHT_ORIENTATIONS, type ItemType, type Placement, type SpacePreset } from './types'
import { validatePlan } from './validator'
import { SPACE_PRESETS } from './presets'

// Hand-checkable fixtures: a 1 m cube space and a few simple boxes.
const SPACE: SpacePreset = {
  id: 'test-cube',
  name: 'test cube',
  kind: 'vehicle',
  length: 1000,
  width: 1000,
  height: 1000,
  maxPayload: 100,
  balance: { maxLengthOffset: 0.1, maxWidthOffset: 0.1 },
  notes: 'test',
  verified: true,
}

const A: ItemType = { sku: 'A', name: 'carton A', length: 500, width: 500, height: 500, weight: 10, fragile: false, crushLimit: 30, allowedOrientations: [...ALL_ORIENTATIONS] }
const F: ItemType = { sku: 'F', name: 'glassware', length: 500, width: 500, height: 500, weight: 5, fragile: true, crushLimit: 10, allowedOrientations: [...UPRIGHT_ORIENTATIONS] }
const L: ItemType = { sku: 'L', name: 'light carton', length: 500, width: 500, height: 500, weight: 2, fragile: false, crushLimit: 50, allowedOrientations: [...ALL_ORIENTATIONS] }
const T: ItemType = { sku: 'T', name: 'tall upright', length: 200, width: 300, height: 600, weight: 4, fragile: false, crushLimit: 20, allowedOrientations: [...UPRIGHT_ORIENTATIONS] }
const C: ItemType = { sku: 'C', name: 'small cube', length: 200, width: 200, height: 200, weight: 10, fragile: false, crushLimit: 25, allowedOrientations: [...ALL_ORIENTATIONS] }
const CATALOG = [A, F, L, T, C]

const place = (id: string, sku: string, x: number, y: number, z: number, orientation: Placement['orientation'] = 'LWH'): Placement =>
  ({ id, sku, x, y, z, orientation })

const codes = (r: ReturnType<typeof validatePlan>) => r.violations.map((v) => v.code).sort()

describe('validatePlan: basics', () => {
  it('accepts an empty plan', () => {
    const r = validatePlan([], CATALOG, SPACE)
    expect(r.valid).toBe(true)
    expect(r.violations).toEqual([])
    expect(r.stats.totalWeight).toBe(0)
    expect(r.stats.centreOfGravity).toBeNull()
  })

  it('accepts two boxes side by side on the floor, centred in width', () => {
    // A1 spans x 0..500, A2 spans x 500..1000; both y 250..750. CoG = (500, 500).
    const r = validatePlan([place('A1', 'A', 0, 250, 0), place('A2', 'A', 500, 250, 0)], CATALOG, SPACE)
    expect(r.valid).toBe(true)
    expect(r.violations).toEqual([])
    expect(r.stats.totalWeight).toBe(20)
    expect(r.stats.centreOfGravity).toEqual({ x: 500, y: 500, z: 250 })
    expect(r.stats.volumeUtilisation).toBeCloseTo(0.25) // 2 x 0.125 m³ of 1 m³
  })

  it('flags unknown SKUs and duplicate ids', () => {
    const r = validatePlan([place('X1', 'NOPE', 0, 0, 0), place('A1', 'A', 0, 0, 0), place('A1', 'A', 500, 0, 0)], CATALOG, SPACE)
    expect(r.valid).toBe(false)
    expect(codes(r)).toContain('UNKNOWN_SKU')
    expect(codes(r)).toContain('DUPLICATE_ID')
  })
})

describe('validatePlan: bounds and overlap', () => {
  it('flags a box sticking out of the space', () => {
    // x 600..1100 > 1000
    const r = validatePlan([place('A1', 'A', 600, 250, 0)], CATALOG, SPACE)
    expect(codes(r)).toContain('OUT_OF_BOUNDS')
    expect(r.valid).toBe(false)
  })

  it('flags a box below the floor', () => {
    const r = validatePlan([place('A1', 'A', 0, 0, -10)], CATALOG, SPACE)
    expect(codes(r)).toContain('OUT_OF_BOUNDS')
  })

  it('flags two overlapping boxes', () => {
    // A1 x 0..500, A2 x 250..750: 250 mm overlap
    const r = validatePlan([place('A1', 'A', 0, 250, 0), place('A2', 'A', 250, 250, 0)], CATALOG, SPACE)
    const overlaps = r.violations.filter((v) => v.code === 'OVERLAP')
    expect(overlaps.map((v) => v.ids)).toEqual([['A1', 'A2']])
    expect(r.valid).toBe(false)
  })

  it('does not treat touching faces as overlap', () => {
    const r = validatePlan([place('A1', 'A', 0, 250, 0), place('A2', 'A', 500, 250, 0)], CATALOG, SPACE)
    expect(codes(r)).not.toContain('OVERLAP')
  })
})

describe('validatePlan: orientation', () => {
  it('rejects lying an upright-only item on its side', () => {
    const r = validatePlan([place('T1', 'T', 0, 0, 0, 'LHW')], CATALOG, SPACE)
    expect(codes(r)).toContain('ORIENTATION_NOT_ALLOWED')
  })

  it('swaps length and width for WLH', () => {
    // T is 200 x 300 x 600. WLH puts 300 along x, 200 along y.
    // At x = 750 it spans 750..1050 and is out of bounds; at x = 700 it fits exactly.
    expect(codes(validatePlan([place('T1', 'T', 750, 0, 0, 'WLH')], CATALOG, SPACE))).toContain('OUT_OF_BOUNDS')
    expect(codes(validatePlan([place('T1', 'T', 700, 0, 0, 'WLH')], CATALOG, SPACE))).not.toContain('OUT_OF_BOUNDS')
  })
})

describe('validatePlan: support', () => {
  it('flags a floating box', () => {
    const r = validatePlan([place('A1', 'A', 0, 0, 500)], CATALOG, SPACE)
    expect(codes(r)).toContain('INSUFFICIENT_SUPPORT')
  })

  it('flags a box with only 50% of its base supported (limit 70%)', () => {
    // Top box shifted 250 mm in x: overlap 250 x 500 = 50% of its 500 x 500 base.
    const r = validatePlan([place('A1', 'A', 0, 250, 0), place('A2', 'A', 250, 250, 500)], CATALOG, SPACE)
    expect(codes(r)).toContain('INSUFFICIENT_SUPPORT')
    expect(r.valid).toBe(false)
  })

  it('accepts a box with 80% of its base supported', () => {
    // Shifted 100 mm: overlap 400 x 500 = 80%.
    const r = validatePlan([place('A1', 'A', 250, 250, 0), place('A2', 'A', 350, 250, 500)], CATALOG, SPACE)
    expect(codes(r)).not.toContain('INSUFFICIENT_SUPPORT')
  })

  it('adds up support from two boxes and splits the load between them', () => {
    // A3 sits across A1 and A2, half on each: 100% supported, 5 kg onto each.
    const r = validatePlan(
      [place('A1', 'A', 0, 250, 0), place('A2', 'A', 500, 250, 0), place('A3', 'A', 250, 250, 500)],
      CATALOG,
      SPACE,
    )
    expect(r.valid).toBe(true)
    expect(r.stats.loadOnTop).toEqual({ A1: 5, A2: 5, A3: 0 })
  })

  it('respects a custom minimum support ratio', () => {
    const plan = [place('A1', 'A', 0, 250, 0), place('A2', 'A', 250, 250, 500)] // 50% supported
    expect(validatePlan(plan, CATALOG, SPACE, { minSupportRatio: 0.5 }).valid).toBe(true)
  })
})

describe('validatePlan: weight and crush', () => {
  it('flags a load over the payload', () => {
    const small = { ...SPACE, maxPayload: 25 }
    // 3 x 10 kg = 30 kg > 25 kg
    const r = validatePlan([place('A1', 'A', 0, 0, 0), place('A2', 'A', 500, 0, 0), place('A3', 'A', 0, 500, 0)], CATALOG, small)
    expect(codes(r)).toContain('OVER_PAYLOAD')
  })

  it('passes weight down a stack and checks the crush limit', () => {
    // Four 10 kg cubes stacked. Loads on top: C1 30, C2 20, C3 10, C4 0.
    // C has crush limit 25, so only C1 (30 kg) fails.
    const stack = [0, 200, 400, 600].map((z, i) => place(`C${i + 1}`, 'C', 400, 400, z))
    const r = validatePlan(stack, CATALOG, SPACE)
    expect(r.stats.loadOnTop).toEqual({ C1: 30, C2: 20, C3: 10, C4: 0 })
    expect(r.violations.filter((v) => v.code === 'CRUSH_LIMIT').map((v) => v.ids)).toEqual([['C1']])
  })

  it('accepts a stack exactly at the crush limit', () => {
    // A has crush limit 30 and a 1 m space fits only 2 high, so use a taller space: 4 A stacked,
    // bottom carries exactly 30 kg.
    const tall = { ...SPACE, height: 2000 }
    const stack = [0, 500, 1000, 1500].map((z, i) => place(`A${i + 1}`, 'A', 250, 250, z))
    const r = validatePlan(stack, CATALOG, tall)
    expect(r.stats.loadOnTop.A1).toBe(30)
    expect(codes(r)).not.toContain('CRUSH_LIMIT')
  })
})

describe('validatePlan: fragile and heavy rules', () => {
  it('rejects a non-fragile box on a fragile one', () => {
    const r = validatePlan([place('F1', 'F', 250, 250, 0), place('A1', 'A', 250, 250, 500)], CATALOG, SPACE)
    expect(codes(r)).toContain('NON_FRAGILE_ON_FRAGILE')
    expect(r.valid).toBe(false)
  })

  it('allows a fragile box on a sturdy one', () => {
    const r = validatePlan([place('A1', 'A', 250, 250, 0), place('F1', 'F', 250, 250, 500)], CATALOG, SPACE)
    expect(r.valid).toBe(true)
    expect(codes(r)).toEqual([])
  })

  it('allows fragile on fragile within the crush limit', () => {
    // F carries 5 kg, its crush limit is 10 kg.
    const r = validatePlan([place('F1', 'F', 250, 250, 0), place('F2', 'F', 250, 250, 500)], CATALOG, SPACE)
    expect(r.valid).toBe(true)
  })

  it('warns, but does not reject, a heavy box on a lighter one', () => {
    // A (10 kg) on L (2 kg); L's crush limit is 50 so it is only a soft rule.
    const r = validatePlan([place('L1', 'L', 250, 250, 0), place('A1', 'A', 250, 250, 500)], CATALOG, SPACE)
    expect(r.valid).toBe(true)
    expect(r.violations).toHaveLength(1)
    expect(r.violations[0]).toMatchObject({ code: 'HEAVY_ON_LIGHT', severity: 'warning', ids: ['A1', 'L1'] })
  })
})

describe('validatePlan: balance', () => {
  it('warns when the load sits in one corner', () => {
    // One box at the corner: CoG (250, 250) is 25% off centre in both axes (limit 10%).
    const r = validatePlan([place('A1', 'A', 0, 0, 0)], CATALOG, SPACE)
    expect(r.valid).toBe(true)
    expect(codes(r)).toEqual(['UNBALANCED_LENGTH', 'UNBALANCED_WIDTH'])
  })

  it('weights the centre of gravity by mass', () => {
    // 10 kg centred at x = 250 and 2 kg centred at x = 750: CoG x = (2500 + 1500) / 12 = 333.3
    const r = validatePlan([place('A1', 'A', 0, 250, 0), place('L1', 'L', 500, 250, 0)], CATALOG, SPACE)
    expect(r.stats.centreOfGravity!.x).toBeCloseTo(333.33, 1)
    expect(codes(r)).toContain('UNBALANCED_LENGTH')
    expect(codes(r)).not.toContain('UNBALANCED_WIDTH')
  })
})

describe('space presets', () => {
  it('has every preset from the brief with positive dimensions, and none verified yet', () => {
    expect(SPACE_PRESETS.map((p) => p.id)).toEqual([
      'tata-ace', 'bada-dost', 'truck-14ft', 'truck-19ft', 'pallet-standard', 'container-20ft', 'container-40ft',
    ])
    for (const p of SPACE_PRESETS) {
      expect(p.length).toBeGreaterThan(0)
      expect(p.width).toBeGreaterThan(0)
      expect(p.height).toBeGreaterThan(0)
      expect(p.maxPayload).toBeGreaterThan(0)
      expect(p.verified).toBe(false)
    }
  })
})
