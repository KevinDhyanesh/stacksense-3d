import { describe, expect, it } from 'vitest'
import { parseCsv, rowsToBillLines } from './rows'

describe('rowsToBillLines', () => {
  it('finds the header under title rows and skips tax and total rows', () => {
    const rows = [
      ['SRI MURUGAN AGENCIES', null, null, null, null],
      ['Invoice No: 118', null, null, 'Date', '22-12-2026'],
      ['S.No', 'Particulars', 'HSN', 'Qty', 'Unit', 'Amount'],
      [1, 'Ghee 1 L x 16', '0405', 6, 'CTN', 54000],
      [null, null, null, null, null, null],
      [2, 'Bisleri water 1 L x 12', '2201', '4', 'Case', 800],
      [null, 'Freight charges', null, 1, null, 500],
      [null, 'CGST @ 9%', null, null, null, 4900],
      [null, 'Total', null, 10, null, 60200],
    ]
    expect(rowsToBillLines(rows)).toEqual([
      { description: 'Ghee 1 L x 16', quantity: 6, unit: 'CTN' },
      { description: 'Bisleri water 1 L x 12', quantity: 4, unit: 'Case' },
    ])
  })

  it('reads the unit written inside the quantity cell, and thousands separators', () => {
    const rows = [['Item Name', 'Quantity'], ['Rice', '1,200 KGS'], ['Butter 500 g', '12 Boxes']]
    expect(rowsToBillLines(rows)).toEqual([
      { description: 'Rice', quantity: 1200, unit: 'KGS' },
      { description: 'Butter 500 g', quantity: 12, unit: 'Boxes' },
    ])
  })

  it('prefers a cases column over a pieces column', () => {
    const rows = [['Product', 'Qty (Pcs)', 'Cases'], ['Cookies 150 g', 64, 2]]
    expect(rowsToBillLines(rows)).toEqual([{ description: 'Cookies 150 g', quantity: 2, unit: 'Cases' }])
  })

  it('takes the unit from a header such as "Qty (Pcs)"', () => {
    const rows = [['Product', 'Qty (Pcs)'], ['Cookies 150 g', 64]]
    expect(rowsToBillLines(rows)).toEqual([{ description: 'Cookies 150 g', quantity: 64, unit: 'Pcs' }])
  })

  it('reads the item code column but not the HSN code', () => {
    const rows = [['SKU', 'HSN Code', 'Description of Goods', 'Qty'], ['DRY-UHT-1Lx12', '0401', 'UHT milk', 3]]
    expect(rowsToBillLines(rows)).toEqual([{ description: 'UHT milk', quantity: 3, code: 'DRY-UHT-1Lx12' }])
  })

  it('keeps products whose name only contains a tax or total word', () => {
    const rows = [['Item', 'Qty'], ['Colgate Total toothpaste', 2], ['Discount biscuits family pack', 3]]
    expect(rowsToBillLines(rows).map((l) => l.quantity)).toEqual([2, 3])
  })

  it('keeps a goods line whose quantity is missing, as 0, so the loader sees it', () => {
    expect(rowsToBillLines([['Item', 'Qty'], ['Paneer', null]])).toEqual([{ description: 'Paneer', quantity: 0 }])
  })

  it('returns nothing when there is no product and quantity header', () => {
    expect(rowsToBillLines([['hello', 'world'], [1, 2]])).toEqual([])
  })
})

describe('parseCsv', () => {
  it('handles quotes, commas inside quotes, CRLF and a byte order mark', () => {
    expect(parseCsv('\uFEFFItem,Qty\r\n"Ghee, 1 L ""pure""",6\r\n')).toEqual([['Item', 'Qty'], ['Ghee, 1 L "pure"', '6']])
  })
})
