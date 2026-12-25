import { expect, it } from 'vitest'
import { getPreset, type ItemType, type Placement } from '@/engine'
import { flatViews } from './flat'

const space = getPreset('tata-ace')
const item: ItemType = { sku: 'A', name: 'A', length: 400, width: 300, height: 200, weight: 5, fragile: false, crushLimit: 50, allowedOrientations: ['LWH'] }
const at = (id: string, x: number, y: number, z: number): Placement => ({ id, sku: 'A', x, y, z, orientation: 'LWH' })
const items = new Map([['A', item]])

it('puts the front on the left and the left wall at the bottom of the view from above', () => {
  const { above, side } = flatViews(space, [at('a', 0, 0, 0)], items, ['a'], 1)
  expect(above[0]).toMatchObject({ x: 0, y: space.width - 300, w: 400, h: 300 })
  expect(side[0]).toMatchObject({ x: 0, y: space.height - 200, w: 400, h: 200 })
})

it('draws the nearest box last: the top one from above, the left one from the side', () => {
  const placements = [at('top', 0, 300, 200), at('left', 0, 0, 0), at('right', 0, 300, 0)]
  const { above, side } = flatViews(space, placements, items, ['left', 'right', 'top'], 3)
  expect(above.at(-1)!.p.id).toBe('top')
  expect(side.at(-1)!.p.id).toBe('left')
})

it('leaves out boxes that are not loaded yet', () => {
  const { above } = flatViews(space, [at('a', 0, 0, 0), at('b', 400, 0, 0)], items, ['b', 'a'], 1)
  expect(above.map((b) => [b.p.id, b.step])).toEqual([['b', 1]])
})
