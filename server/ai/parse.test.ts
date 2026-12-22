import { describe, expect, it } from 'vitest'
import { parseEstimates, parseLines } from './parse.ts'

describe('parseLines', () => {
  it('keeps good lines, trims text and drops blanks', () => {
    const text = JSON.stringify({ lines: [
      { description: ' Ghee 1 L ', quantity: 6, unit: 'CTN', code: '' },
      { description: '', quantity: 2 },
      { description: 'Paneer', quantity: 'abc' },
    ] })
    expect(parseLines(text)).toEqual([{ description: 'Ghee 1 L', quantity: 6, unit: 'CTN' }, { description: 'Paneer', quantity: 0 }])
  })
  it('reads JSON wrapped in a code fence', () => {
    expect(parseLines('```json\n{"lines":[]}\n```')).toEqual([])
  })
  it.each(['', 'sorry', '[]', '{"lines":3}'])('refuses an unusable answer: %j', (bad) => {
    expect(() => parseLines(bad)).toThrow(/could not be read/)
  })
})

describe('parseEstimates', () => {
  const good = { index: 0, length: 400, width: 300, height: 250, weight: 9.5, fragile: false }
  it('ties estimates to descriptions by index', () => {
    const text = JSON.stringify({ items: [{ ...good, index: 1 }, good] })
    expect(parseEstimates(text, ['A', 'B'])).toEqual({ A: { length: 400, width: 300, height: 250, weight: 9.5, fragile: false }, B: { length: 400, width: 300, height: 250, weight: 9.5, fragile: false } })
  })
  it('drops impossible sizes and unknown indexes', () => {
    const text = JSON.stringify({ items: [{ ...good, height: 0 }, { ...good, index: 7 }, { ...good, index: 1, weight: 1e9 }] })
    expect(parseEstimates(text, ['A', 'B'])).toEqual({})
  })
})
