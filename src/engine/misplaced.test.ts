import { describe, expect, it } from 'vitest'
import { replanMisplaced, replanMisplacedFull, whereItStands, type Spot } from './misplaced'
import { pack, type LoadLine } from './packer'
import { getPreset, SPACE_PRESETS } from './presets'
import { createRng } from './random'
import type { PartLoad } from './replan'
import { CATALOG } from './sample'
import { loadingSequence } from './sequence'
import type { ItemType, Placement } from './types'
import { validatePlan } from './validator'

const cube = (sku: string, extra: Partial<ItemType> = {}): ItemType => ({ sku, name: sku, length: 500, width: 500, height: 500, weight: 10, fragile: false, crushLimit: 100, allowedOrientations: ['LWH'], ...extra })
const items = [cube('A'), cube('B'), cube('C'), cube('F', { fragile: true }), cube('H', { weight: 200 })]
const ace = getPreset('tata-ace') // 2520 x 1490 x 1500
const at = (id: string, x: number, y = 0, z = 0): Placement => ({ id, sku: id.split('#')[0], x, y, z, orientation: 'LWH' })
const load = (placements: Placement[], confirmed: string[] = [], unplaced: string[] = []): PartLoad =>
  ({ placements, order: loadingSequence(placements, items, ace, confirmed).order, confirmed, unplaced, items, space: ace })
const spot = (x: number, y: number, on: Spot['on'] = 'floor'): Spot => ({ x, y, on, orientation: 'LWH' })

describe('whereItStands', () => {
  const l = load([at('A#1', 0), at('B#1', 500)], ['A#1'])
  const stands = (s: Spot, from = l, id = 'B#1') => whereItStands(from, id, s)
  it('takes a clear place as measured', () => {
    expect(stands(spot(900, 300))).toEqual({ placement: at('B#1', 900, 300) })
  })
  it('closes up small measuring errors against a box and a wall', () => {
    expect(stands(spot(480, 0))).toEqual({ placement: at('B#1', 500) })
    expect(stands(spot(0, 485))).toEqual({ placement: at('B#1', 0, 500) })
    expect(stands(spot(2040, -20))).toEqual({ placement: at('B#1', 2020) })
  })
  it('works out the height on other boxes', () => {
    expect(stands(spot(20, 0, 'boxes'))).toEqual({ placement: at('B#1', 20, 0, 500) })
  })
  it.each<[string, Spot, RegExp]>([
    ['outside', spot(2300, 0), /outside the vehicle/],
    ['empty numbers', spot(NaN, 0), /both distances/],
    ['a taken place', spot(200, 0), /Step 1 is already there/],
    ['nothing underneath', spot(1500, 0, 'boxes'), /No loaded box is under/],
    ['an overhang', spot(250, 0, 'boxes'), /hangs over the edge/],
  ])('refuses %s', (_, s, why) => {
    expect(stands(s)).toEqual({ problem: expect.stringMatching(why) })
  })
  it('refuses unsafe stacking', () => {
    expect(stands(spot(0, 0, 'boxes'), load([at('F#1', 0), at('B#1', 500)], ['F#1']))).toEqual({ problem: expect.stringMatching(/fragile/) })
    expect(stands(spot(0, 0, 'boxes'), load([at('A#1', 0), at('H#1', 500)], ['A#1']), 'H#1')).toEqual({ problem: expect.stringMatching(/too heavy/) })
  })
})

describe('replanMisplaced', () => {
  it('locks the box there and changes nothing when it is in nobody\'s way', () => {
    const r = replanMisplaced(load([at('A#1', 0), at('B#1', 500)]), at('A#1', 0, 700))
    expect(r).toMatchObject({ changed: [], lost: [], order: ['A#1', 'B#1'] })
    expect(r.placements).toContainEqual(at('A#1', 0, 700))
    expect(r.placements).toContainEqual(at('B#1', 500))
  })
  it('moves only the box whose place was taken', () => {
    const r = replanMisplaced(load([at('A#1', 0), at('B#1', 0, 500), at('C#1', 1000)]), at('A#1', 0, 500))
    expect(r.changed).toEqual(['B#1'])
  })
  it('changes nothing when it took the place of an identical box', () => {
    const r = replanMisplaced(load([at('A#1', 0), at('B#1', 0, 0, 500), at('A#2', 0, 900)]), at('A#1', 0, 900))
    expect(r.changed).toEqual([])
    expect(r.placements).toContainEqual(at('A#2', 0))
    expect(r.placements).toContainEqual(at('B#1', 0, 0, 500))
  })
  it('re-places what it shuts in and what stood on its planned place', () => {
    const shut = replanMisplaced(load([at('A#1', 0), at('B#1', 0, 500)]), at('A#1', 800, 500))
    expect(shut.changed).toEqual(['B#1'])
    expect(shut.liftOver).toEqual([])
    const stood = replanMisplaced(load([at('A#1', 0), at('B#1', 0, 0, 500)]), at('A#1', 0, 700))
    expect(stood.changed).toEqual(['B#1'])
  })
})

describe('stress: 400 seeded part-loads with a misplaced box', () => {
  it('both approaches keep the loaded boxes and stay valid after every box', () => {
    const rng = createRng(7)
    const failures: string[] = []
    let moved = 0
    for (let i = 0; i < 400; i++) {
      const space = rng.pick(SPACE_PRESETS.filter((p) => p.kind !== 'container'))
      const lines: LoadLine[] = Array.from({ length: rng.int(2, 8) }, (_, k) => ({ item: { ...rng.pick(CATALOG), sku: `S${k}` }, quantity: rng.int(1, 8) }))
      const its = lines.map((l) => l.item)
      const p = pack(lines, space)
      if (p.placements.length < 2) continue
      const { order } = loadingSequence(p.placements, its, space)
      const confirmed = order.slice(0, rng.int(0, order.length - 1))
      const id = order[confirmed.length]
      const part: PartLoad = { placements: p.placements, order, unplaced: p.unplaced, confirmed, items: its, space }
      const item = its.find((x) => x.sku === id.split('#')[0])!
      let found: Placement | null = null
      for (let t = 0; t < 30 && !found; t++) {
        const r = whereItStands(part, id, { x: rng.int(0, space.length), y: rng.int(0, space.width), on: rng.chance(0.6) ? 'floor' : 'boxes', orientation: rng.pick(item.allowedOrientations) })
        if ('placement' in r) found = r.placement
      }
      if (!found) continue
      moved++
      const loaded = [...confirmed, id]
      const inside = new Map([...p.placements.filter((q) => confirmed.includes(q.id)), found].map((q) => [q.id, JSON.stringify(q)]))
      for (const [name, r] of [['C', replanMisplaced(part, found)], ['A', replanMisplacedFull(part, found)]] as const) {
        const fail = (why: string) => failures.push(`${i} ${name}: ${why}`)
        const byId = new Map(r.placements.map((q) => [q.id, q]))
        if (new Set([...r.order, ...r.unplaced]).size !== p.placements.length + p.unplaced.length || r.order.length !== r.placements.length) fail('boxes lost, invented or repeated')
        if (r.order.slice(0, loaded.length).join() !== loaded.join()) fail('loaded order changed')
        for (const [k, v] of inside) if (JSON.stringify(byId.get(k)) !== v) fail(`${k} moved`)
        if (r.liftOver.some((x) => !loaded.includes(x))) fail(`blocked: ${r.liftOver}`)
        for (let n = loaded.length; n <= r.order.length; n++) {
          const v = validatePlan(r.order.slice(0, n).map((x) => byId.get(x)!), its, space)
          if (!v.valid) { fail(`invalid after ${n}: ${v.violations.find((x) => x.severity === 'error')!.message}`); break }
        }
      }
    }
    expect(failures.slice(0, 8)).toEqual([])
    expect(moved).toBeGreaterThan(300)
  }, 60_000)
})
