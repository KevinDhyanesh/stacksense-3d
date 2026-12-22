import { describe, expect, it } from 'vitest'
import { getPreset, pack, validatePlan } from '@/engine'
import { CATALOG } from '@/engine/sample'
import { applyEstimates, buildRows, chooseProduct, confirmRow, editDraft, editSavedItem, finishReview, needsEstimate, rowProblem, setBoxes, startNewProduct } from './review'
import { EMPTY_STORE } from './store'

const item = (sku: string) => CATALOG.find((i) => i.sku === sku)!
const UHT = 'UHT milk 1 L tetra pack x 12'
const chair = { length: 600, width: 550, height: 900, weight: 4, fragile: false }

describe('buildRows', () => {
  it('passes a sure line straight through', () => {
    const [row] = buildRows([{ description: UHT, quantity: 4, unit: 'CTN' }], CATALOG, {})
    expect(row).toMatchObject({ item: { sku: 'DRY-UHT-1Lx12' }, boxes: 4 })
    expect(rowProblem(row)).toBeNull()
  })
  it('adds up the same product billed twice', () => {
    const rows = buildRows([{ description: UHT, quantity: 4, unit: 'CTN' }, { description: UHT.toUpperCase(), quantity: 2, unit: 'ctn' }], CATALOG, {})
    expect(rows).toHaveLength(1)
    expect(rows[0].boxes).toBe(6)
  })
  it('keeps the same product apart when billed in different units', () => {
    const rows = buildRows([{ description: UHT, quantity: 4, unit: 'CTN' }, { description: UHT, quantity: 24, unit: 'pcs' }], CATALOG, {})
    expect(rows.map((r) => r.boxes)).toEqual([4, 2])
    const { lines } = finishReview(rows, EMPTY_STORE, CATALOG)
    expect(lines).toEqual([{ item: item('DRY-UHT-1Lx12'), quantity: 6 }])
  })
})

describe('decisions', () => {
  it('blocks a doubtful match until the loader confirms it', () => {
    const [row] = buildRows([{ description: 'Amul Butter 500 g x 20', quantity: 3, unit: 'CTN' }], CATALOG, {})
    expect(rowProblem(row)).toBe('Is this the right product?')
    expect(rowProblem(confirmRow(row))).toBeNull()
  })
  it('blocks a doubtful count until it is confirmed or typed', () => {
    const [row] = buildRows([{ description: UHT, quantity: 4, unit: 'Nos' }], CATALOG, {})
    expect(rowProblem(row)).toBe('Is this the right number of boxes?')
    expect(rowProblem(confirmRow(row))).toBeNull()
    expect(rowProblem(setBoxes(row, 5))).toBeNull()
  })
  it('typing the count does not confirm a doubtful product', () => {
    const [row] = buildRows([{ description: 'Amul Butter 500 g x 20', quantity: 3, unit: 'CTN' }], CATALOG, {})
    expect(rowProblem(setBoxes(row, 5))).toBe('Is this the right product?')
  })
  it('recounts boxes when another product is chosen', () => {
    const [row] = buildRows([{ description: 'Ghee 1 L', quantity: 48, unit: 'pcs' }], CATALOG, {})
    const chosen = chooseProduct(row, item('DRY-GHEE-JAR1Lx12'))
    expect(chosen.boxes).toBe(4)
    expect(rowProblem(chosen)).toBeNull()
  })
  it('will not accept zero, fractional or huge counts', () => {
    const [row] = buildRows([{ description: UHT, quantity: 0, unit: 'CTN' }], CATALOG, {})
    expect(rowProblem(confirmRow(row))).toMatch(/number of boxes/)
    expect(rowProblem(setBoxes(row, 1.5))).toMatch(/number of boxes/)
    expect(rowProblem(setBoxes(row, 100000))).toMatch(/number of boxes/)
  })
})

describe('new products', () => {
  const [fresh] = buildRows([{ description: 'Plastic chair', quantity: 2, unit: 'CTN' }], CATALOG, {})

  it('needs a size, then a confirmation', () => {
    expect(needsEstimate(fresh)).toBe(true)
    expect(rowProblem(fresh)).toBe('New product: enter its box size and weight')
    const [filled] = applyEstimates([fresh], { 'Plastic chair': chair })
    expect(needsEstimate(filled)).toBe(false)
    expect(rowProblem(filled)).toBe('AI estimate: check the size and weight')
    expect(rowProblem(confirmRow(filled))).toBeNull()
  })
  it('does not overwrite sizes the loader already typed', () => {
    const typed = editDraft(fresh, { length: 700 })
    expect(applyEstimates([typed], { 'Plastic chair': chair })[0].draft?.length).toBe(700)
  })
  it('stays flagged as an estimate when accepted unchanged, or while either number is still a guess', () => {
    const [filled] = applyEstimates([fresh], { 'Plastic chair': chair })
    const saved = (row: typeof filled) => finishReview([confirmRow(row)], EMPTY_STORE, CATALOG).lines[0].item
    expect(saved(filled).estimated).toBe(true)
    expect(saved(editDraft(filled, { weight: 5 }))).toMatchObject({ weight: 5, estimated: true, meta: { dims: 'ai-estimate', weight: 'measured' } })
    expect(saved(editDraft(editDraft(filled, { weight: 5 }), { height: 850 })).estimated).toBe(false)
  })
  it('asks about the count too when that is doubtful', () => {
    const rows = buildRows([{ description: 'Zandu Balm', quantity: 240, unit: 'PCS' }, { description: 'Amul Butter 500 g x 20', quantity: 240, unit: 'NOS' }], CATALOG, {})
    const [balm, butter] = applyEstimates(rows, { 'Zandu Balm': chair })
    expect(rowProblem(balm)).toBe('AI estimate: check the size, weight and number of boxes')
    expect(rowProblem(butter)).toBe('Is this the right product and number of boxes?')
  })
  it('keeps a Fragile tick made before the estimate arrives', () => {
    expect(applyEstimates([editDraft(fresh, { fragile: true })], { 'Plastic chair': chair })[0].draft?.fragile).toBe(true)
  })
  it('does not hide an unreadable quantity behind a readable one', () => {
    const rows = buildRows([{ description: UHT, quantity: 5, unit: 'CTN' }, { description: UHT, quantity: 0, unit: 'CTN' }], CATALOG, {})
    expect(rows).toHaveLength(2)
  })
  it('is known the next time the bill is read, and its size can be corrected', () => {
    const [filled] = applyEstimates([fresh], { 'Plastic chair': chair })
    const { store } = finishReview([confirmRow(filled)], EMPTY_STORE, CATALOG)
    const [again] = buildRows([{ description: 'PLASTIC CHAIR', quantity: 1, unit: 'NOS' }], [...CATALOG, ...store.items], store.aliases)
    expect(rowProblem(again)).toBeNull()
    const edited = confirmRow(editDraft(editSavedItem(again), { height: 850, weight: 4.2 }))
    const second = finishReview([edited], store, CATALOG)
    expect(second.store.items).toHaveLength(1)
    expect(second.store.items[0]).toMatchObject({ sku: again.item!.sku, height: 850, estimated: false })
  })
  it('applies a corrected size to every line of that product', () => {
    const { store } = finishReview([confirmRow(applyEstimates([fresh], { 'Plastic chair': chair })[0])], EMPTY_STORE, CATALOG)
    const rows = buildRows([{ description: 'Plastic chair', quantity: 1, unit: 'CTN' }, { description: 'Plastic chair', quantity: 1, unit: 'box' }], [...CATALOG, ...store.items], store.aliases)
    const edited = confirmRow(editDraft(editSavedItem(rows[0]), { height: 850 }))
    expect(finishReview([edited, rows[1]], store, CATALOG).lines).toMatchObject([{ item: { height: 850 }, quantity: 2 }])
  })
  it('lets the loader say a suggested match is really a new product', () => {
    const [row] = buildRows([{ description: 'Amul Butter 500 g x 20', quantity: 3, unit: 'CTN' }], CATALOG, {})
    expect(rowProblem(startNewProduct(row))).toBe('New product: enter its box size and weight')
  })
  it('refuses impossible sizes', () => {
    const [filled] = applyEstimates([fresh], { 'Plastic chair': { ...chair, length: 0 } })
    expect(rowProblem(confirmRow(filled))).toBe('New product: enter its box size and weight')
  })
})

describe('finishReview', () => {
  it('remembers a confirmed wording', () => {
    const [row] = buildRows([{ description: 'Amul Butter 500 g x 20', quantity: 3, unit: 'CTN' }], CATALOG, {})
    const { store } = finishReview([confirmRow(row)], EMPTY_STORE, CATALOG)
    expect(buildRows([{ description: 'amul butter 500g x 20', quantity: 1, unit: 'box' }], CATALOG, store.aliases).map(rowProblem)).toEqual([null])
  })
  it('refuses to finish while a line is undecided', () => {
    const rows = buildRows([{ description: 'Plastic chair', quantity: 2, unit: 'CTN' }], CATALOG, {})
    expect(() => finishReview(rows, EMPTY_STORE, CATALOG)).toThrow()
  })
  it('gives lines the packer turns into a valid plan', () => {
    const rows = buildRows([{ description: UHT, quantity: 4, unit: 'CTN' }, { description: 'Plastic chair', quantity: 2, unit: 'CTN' }], CATALOG, {})
    const ready = applyEstimates(rows, { 'Plastic chair': chair }).map(confirmRow)
    const { lines } = finishReview(ready, EMPTY_STORE, CATALOG)
    const space = getPreset('tata-ace')
    const plan = pack(lines, space)
    expect(plan.unplaced).toEqual([])
    expect(validatePlan(plan.placements, lines.map((l) => l.item), space).valid).toBe(true)
  })
})
