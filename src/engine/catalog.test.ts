import { describe, expect, it } from 'vitest'
import { pack } from './packer'
import { getPreset } from './presets'
import { CATALOG, SAMPLE_LOAD } from './sample'
import { ALL_ORIENTATIONS } from './types'
import { validatePlan } from './validator'

describe('product catalog', () => {
  it('has 118 well-formed SKUs', () => {
    expect(CATALOG).toHaveLength(118)
    expect(new Set(CATALOG.map((i) => i.sku)).size).toBe(118)
    for (const i of CATALOG) {
      expect(i.length * i.width * i.height * i.weight).toBeGreaterThan(0)
      expect(i.crushLimit).toBeGreaterThanOrEqual(0)
      expect(i.allowedOrientations.length).toBeGreaterThan(0)
      for (const o of i.allowedOrientations) expect(ALL_ORIENTATIONS).toContain(o)
    }
  })

  it('packs the sample dispatch into a Tata Ace with no validator errors', () => {
    const ace = getPreset('tata-ace')
    const r = pack(SAMPLE_LOAD, ace)
    expect(r.unplaced).toEqual([])
    expect(validatePlan(r.placements, CATALOG, ace).valid).toBe(true)
  })

  // One of each of the 118 SKUs is about 88% of a 14 ft truck by volume, so use the 19 ft truck.
  it('packs one of every SKU into a 19 ft truck with no validator errors', () => {
    const truck = getPreset('truck-19ft')
    const r = pack(CATALOG.map((item) => ({ item, quantity: 1 })), truck)
    expect(validatePlan(r.placements, CATALOG, truck).valid).toBe(true)
    expect(r.unplaced).toEqual([])
  })
})
