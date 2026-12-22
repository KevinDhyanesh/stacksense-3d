import { describe, expect, it } from 'vitest'
import { CATALOG } from '@/engine/sample'
import { boxesFor } from './boxes'

const item = (sku: string) => CATALOG.find((i) => i.sku === sku)!
const count = (quantity: number, unit: string | undefined, sku: string) => {
  const r = boxesFor({ description: '', quantity, unit }, item(sku))
  return [r.boxes, r.sure]
}

describe('boxesFor', () => {
  it.each(['CTN', 'Cases', 'box'])('counts %s as boxes', (unit) => {
    expect(count(6, unit, 'DRY-UHT-1Lx12')).toEqual([6, true])
  })
  it('counts bags and tins as boxes only when a box holds one', () => {
    expect(count(6, 'Bags', 'BLK-GRAIN-JUTE50')).toEqual([6, true])
    expect(count(4, 'TIN', 'BLK-OIL-TIN15L')).toEqual([4, true])
    expect(count(24, 'TIN', 'DRY-GHEE-TIN1Lx12')).toEqual([24, false])
    expect(count(30, 'BAG', 'DRY-SMP-1KGx15')).toEqual([30, false])
  })
  it('asks when case goods are billed without a unit', () => {
    expect(count(240, undefined, 'DRY-BUTTER-TBL500x30')).toEqual([240, false])
    expect(count(2, undefined, 'APP-MWO-SOLO23')).toEqual([2, true])
  })
  it('compares a pieces column with the cases column', () => {
    const both = (alsoPieces: number) => boxesFor({ description: '', quantity: 2, unit: 'Cases', alsoPieces }, item('DRY-UHT-1Lx12')).sure
    expect(both(24)).toBe(true)
    expect(both(8)).toBe(false)
  })
  it('is never sure about a quantity that was only partly read', () => {
    expect(boxesFor({ description: '', quantity: 10, unit: 'CTN', doubt: 'Billed "10+2"' }, item('DRY-UHT-1Lx12'))).toEqual({ boxes: 10, sure: false, note: 'Billed "10+2"' })
  })
  it('divides pieces by the case pack', () => {
    expect(count(96, 'PCS', 'DRY-GHEE-1Lx16')).toEqual([6, true])
  })
  it('rounds a part case up and asks for a check', () => {
    expect(count(100, 'pcs', 'DRY-GHEE-1Lx16')).toEqual([7, false])
  })
  it('reads the pack count of glass cases', () => {
    expect(count(48, 'btl', 'DRY-SFM-GLASS6x4')).toEqual([2, true])
  })
  it('turns kilograms and quintals into bags', () => {
    expect(count(200, 'KGS', 'BLK-GRAIN-JUTE50')).toEqual([4, true])
    expect(count(2, 'Qtl', 'BLK-GRAIN-JUTE50')).toEqual([4, true])
  })
  it('turns kilograms into cases of 30 x 500 g', () => {
    expect(count(30, 'kg', 'DRY-BUTTER-TBL500x30')).toEqual([2, true])
  })
  it('turns litres into tins and cases', () => {
    expect(count(60, 'Ltr', 'BLK-OIL-TIN15L')).toEqual([4, true])
    expect(count(24, 'L', 'DRY-UHT-1Lx12')).toEqual([2, true])
  })
  it('counts "Nos" as boxes for one-unit items but asks for a check on case goods', () => {
    expect(count(2, 'Nos', 'APP-MWO-SOLO23')).toEqual([2, true])
    expect(count(2, 'Nos.', 'DRY-UHT-1Lx12')).toEqual([2, false])
  })
  it('does not ask again about "Nos" for a product added from a bill', () => {
    const stool = { ...item('APP-MWO-SOLO23'), sku: 'USR-STOOL', meta: { category: 'Added from a bill' } }
    expect(boxesFor({ description: '', quantity: 5, unit: 'NOS' }, stool)).toEqual({ boxes: 5, sure: true })
  })
  it('asks for a check when the unit cannot be converted', () => {
    expect(count(10, 'kg', 'GEN-5PLY-12x12x12')).toEqual([10, false])
    expect(count(10, 'DOZ', 'DRY-UHT-1Lx12')).toEqual([10, true])
    expect(count(3, 'bundle', 'DRY-UHT-1Lx12')).toEqual([3, false])
  })
  it('asks for a check on zero, negative or fractional box counts', () => {
    expect(count(0, 'CTN', 'DRY-UHT-1Lx12')).toEqual([0, false])
    expect(count(-2, 'CTN', 'DRY-UHT-1Lx12')).toEqual([0, false])
    expect(count(2.5, 'CTN', 'DRY-UHT-1Lx12')).toEqual([3, false])
  })
})
