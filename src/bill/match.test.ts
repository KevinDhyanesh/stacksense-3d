import { describe, expect, it } from 'vitest'
import { CATALOG } from '@/engine/sample'
import { aliasKey, createMatcher } from './match'

const match = createMatcher(CATALOG, {})
const of = (description: string, code?: string) => {
  const m = match({ description, quantity: 1, code })
  return [m.item?.sku ?? null, m.status]
}

describe('createMatcher', () => {
  it('matches every catalog product to itself by its own name, unless another has the same name', () => {
    for (const item of CATALOG) {
      const m = match({ description: item.name, quantity: 1 })
      expect(m.item?.name, item.sku).toBe(item.name)
    }
  })

  it.each([
    ['UHT Milk 1Ltr Tetra Pack 1x12', 'DRY-UHT-1Lx12'],
    ['BISLERI WATER 1L X 12', 'BEV-WATER-1Lx12'],
    ['Samsung Refrigerator RT28C3052S8', 'APP-FRIDGE-DD236'],
    ['Table Butter 500gm x 30', 'DRY-BUTTER-TBL500x30'],
    ['Edible Oil 15 Ltr Tin', 'BLK-OIL-TIN15L'],
  ])('is sure about %s', (text, sku) => {
    expect(of(text)).toEqual([sku, 'matched'])
  })

  it('trusts an exact SKU code over the wording', () => {
    expect(of('something else', 'dry-uht-1lx12')).toEqual(['DRY-UHT-1Lx12', 'matched'])
  })

  it('survives a spelling slip from a photo', () => {
    expect(of('Tabel Buter 500 g x 30')[0]).toBe('DRY-BUTTER-TBL500x30')
  })

  it('asks for a check when several products fit equally well', () => {
    expect(of('Ghee 1 L x 16')[1]).toBe('check')
  })

  it('asks for a check when the bill names a brand the catalog has never seen', () => {
    const [sku, status] = of('Amul Butter 500 g x 20')
    expect(sku).toBe('DRY-BUTTER-500x20')
    expect(status).toBe('check')
  })

  it('is never sure when the pack size differs', () => {
    expect(of('Table butter 200 g x 30')[1]).not.toBe('matched')
  })

  it.each(['HP Laptop 15s', 'Surf Excel detergent 1 kg x 12', 'Plastic chair', '500 g', ''])('says %j is new', (text) => {
    expect(of(text)).toEqual([null, 'new'])
  })

  it.each(['Milk pouch 500 ml', 'A2 Ghee 500 ml x 12', 'Goat Ghee 180 ml', 'Turmeric Milk 200 g', 'Glass jar 500 ml'])('never claims to be sure about %s', (text) => {
    expect(of(text)[1]).not.toBe('matched')
  })

  it('reads a model number from the code column, even over a remembered wording', () => {
    const line = { description: 'Samsung Refrigerator', quantity: 1 }
    const m = createMatcher(CATALOG, { [aliasKey(line.description, 'RT28C3052S8')]: 'APP-FRIDGE-DD236' })
    expect(m({ ...line, code: 'RT56HG7A61SL' }).item?.sku).toBe('APP-FRIDGE-DD530')
    expect(m({ ...line, code: 'UNKNOWN-1' }).status).not.toBe('matched')
  })

  it('remembers what the loader chose for a wording', () => {
    const remembered = createMatcher(CATALOG, { [aliasKey('Aavin Ghee 1L')]: 'DRY-GHEE-JAR1Lx12' })
    expect(remembered({ description: 'AAVIN  ghee 1 l', quantity: 1 })).toMatchObject({ item: { sku: 'DRY-GHEE-JAR1Lx12' }, status: 'matched' })
  })

  it('ignores a remembered SKU that no longer exists', () => {
    const stale = createMatcher(CATALOG, { [aliasKey('plastic chair')]: 'GONE' })
    expect(stale({ description: 'plastic chair', quantity: 1 }).status).toBe('new')
  })
})
