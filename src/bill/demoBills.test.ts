/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { pack, suggestSmallestSpace, validatePlan, type LoadLine } from '@/engine'
import { CATALOG } from '@/engine/sample'
import { DEMO_BILLS, demoBillUrl, findDemoBill } from './demoBills'
import { buildRows } from './review'

test.each(DEMO_BILLS)('$id: the picture belongs to its saved lines', async (bill) => {
  expect((await findDemoBill(new Blob([readFileSync(`public${demoBillUrl(bill.id)}`)])))?.id).toBe(bill.id)
})

test.each(DEMO_BILLS)('$id: makes a valid plan that fits a vehicle', (bill) => {
  const known = buildRows(bill.lines, CATALOG, {}).filter((r) => r.item)
  const load: LoadLine[] = known.map((r) => ({ item: r.item!, quantity: r.boxes }))
  const found = suggestSmallestSpace(load, { kind: 'vehicle' })
  expect(found).not.toBeNull()
  const plan = pack(load, found!.space)
  expect(plan.unplaced).toHaveLength(0)
  expect(validatePlan(plan.placements, load.map((l) => l.item), found!.space).valid).toBe(true)
})
