import { describe, expect, it } from 'vitest'
import { crushLimitFor, EMPTY_STORE, loadStore, makeItem, saveStore, STORE_KEY } from './store'

const memory = (initial: Record<string, string> = {}) => {
  const data = { ...initial }
  return { data, getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => { data[k] = v } }
}
const MEASURED = { dims: 'measured', weight: 'measured' } as const
const draft = { name: 'Plastic chair', length: 600, width: 550, height: 900, weight: 4, fragile: false }

describe('catalog store', () => {
  it('gives back what was saved', () => {
    const s = memory()
    const store = { items: [makeItem(draft, MEASURED, [])], aliases: { plasticchair: 'USR-PLASTIC-CHAIR' } }
    expect(saveStore(store, s)).toBe(true)
    expect(loadStore(s)).toEqual(store)
  })
  it.each(['not json', 'null', '[]', '{"items":5,"aliases":[]}'])('starts empty from damaged data: %s', (bad) => {
    expect(loadStore(memory({ [STORE_KEY]: bad }))).toEqual(EMPTY_STORE)
  })
  it('drops saved items that are not usable boxes', () => {
    const good = makeItem(draft, MEASURED, [])
    const s = memory({ [STORE_KEY]: JSON.stringify({ items: [good, { ...good, length: -5 }, { sku: 'x' }, null], aliases: { a: 'b', c: 4 } }) })
    expect(loadStore(s)).toEqual({ items: [good], aliases: { a: 'b' } })
  })
  it('reports a full or blocked storage instead of throwing', () => {
    const full = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('quota') } }
    expect(loadStore(full)).toEqual(EMPTY_STORE)
    expect(saveStore(EMPTY_STORE, full)).toBe(false)
  })
})

describe('makeItem', () => {
  it('makes an upright item with the 3-ply crush rule', () => {
    const item = makeItem(draft, MEASURED, [])
    expect(item).toMatchObject({ sku: 'USR-PLASTIC-CHAIR', allowedOrientations: ['LWH', 'WLH'], estimated: false, crushLimit: crushLimitFor(600, 550) })
  })
  it('keeps the estimate flag on numbers nobody measured', () => {
    expect(makeItem(draft, { dims: 'measured', weight: 'ai-estimate' }, []).estimated).toBe(true)
  })
  it('never reuses a SKU', () => {
    expect(makeItem(draft, MEASURED, ['USR-PLASTIC-CHAIR', 'USR-PLASTIC-CHAIR-2']).sku).toBe('USR-PLASTIC-CHAIR-3')
  })
  it('still makes a SKU when the name has no Latin letters', () => {
    expect(makeItem({ ...draft, name: 'நெய்' }, MEASURED, []).sku).toBe('USR-ITEM')
  })
})

describe('crushLimitFor', () => {
  it('agrees with the catalog rule for a 3-ply carton', () => {
    // McKee: 5.87 x 3500 N/m x sqrt(0.003 m x 1.2 m) / 9.81 / 4
    expect(crushLimitFor(300, 300)).toBe(31)
  })
})
