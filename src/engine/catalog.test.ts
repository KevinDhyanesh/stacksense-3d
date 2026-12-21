import { describe, expect, it } from 'vitest'
import { pack } from './packer'
import { getPreset } from './presets'
import { CATALOG, SAMPLE_LOAD } from './sample'
import { ALL_ORIENTATIONS } from './types'
import { validatePlan } from './validator'

describe('product catalog', () => {
  it('has 48 well-formed SKUs', () => {
    expect(CATALOG).toHaveLength(48)
    expect(new Set(CATALOG.map((i) => i.sku)).size).toBe(48)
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

  it('packs one of every SKU into a 14 ft truck with no validator errors', () => {
    const truck = getPreset('truck-14ft')
    const r = pack(CATALOG.map((item) => ({ item, quantity: 1 })), truck)
    expect(validatePlan(r.placements, CATALOG, truck).valid).toBe(true)
    expect(r.unplaced).toEqual([])
  })
})
