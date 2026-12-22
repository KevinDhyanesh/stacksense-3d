import { describe, expect, it } from 'vitest'
import { pack, type LoadLine } from './packer'
import { getPreset, SPACE_PRESETS } from './presets'
import { createRng } from './random'
import { changedPlaces, notLoaded, replanFull, replanMissing, type MissingInput, type Replan } from './replan'
import { CATALOG } from './sample'
import { loadingSequence } from './sequence'
import type { ItemType, Placement } from './types'
import { validatePlan } from './validator'

const cube = (sku: string, extra: Partial<ItemType> = {}): ItemType => ({ sku, name: sku, length: 500, width: 500, height: 500, weight: 10, fragile: false, crushLimit: 100, allowedOrientations: ['LWH'], ...extra })
const at = (id: string, x: number, y = 0, z = 0): Placement => ({ id, sku: id.split('#')[0], x, y, z, orientation: 'LWH' })
const ace = getPreset('tata-ace')
const items = ['A', 'B', 'C'].map((s) => cube(s))
const input = (placements: Placement[], sku: string, more: Partial<MissingInput> = {}): MissingInput => ({
  placements, order: loadingSequence(placements, items, ace).order, unplaced: [], confirmed: [], items, space: ace, sku, count: 1, ...more,
})
const place = (r: Replan, id: string) => r.placements.find((p) => p.id === id)

describe('replanMissing', () => {
  it('changes nothing when no box rests on the missing one', () => {
    const r = replanMissing(input([at('A#1', 0), at('B#1', 500), at('C#1', 1000)], 'B'))
    expect(r).toMatchObject({ method: 'dependency', changed: [], lost: [], unplaced: [], order: ['A#1', 'C#1'] })
  })
  it('re-places only the box that stood on the missing one', () => {
    const r = replanMissing(input([at('A#1', 0), at('B#1', 0, 0, 500), at('C#1', 1000)], 'A'))
    expect(r.changed).toEqual(['B#1'])
    expect(place(r, 'B#1')!.z).toBe(0)
    expect(place(r, 'C#1')).toEqual(at('C#1', 1000))
  })
  it('follows a stack all the way up', () => {
    const r = replanMissing(input([at('A#1', 0), at('B#1', 0, 0, 500), at('C#1', 0, 0, 1000)], 'A'))
    expect(r.changed.sort()).toEqual(['B#1', 'C#1'])
  })
  it('leaves out the copy that disturbs least, since copies are interchangeable', () => {
    const r = replanMissing(input([at('A#1', 0), at('B#1', 0, 0, 500), at('A#2', 1000)], 'A'))
    expect(r.placements.map((p) => p.id).sort()).toEqual(['A#1', 'B#1'])
    expect(r.changed).toEqual([])
  })
  it('counts a box that had no room as the missing one first', () => {
    const ps = [at('A#1', 0), at('B#1', 0, 0, 500)]
    expect(replanMissing(input(ps, 'A', { unplaced: ['A#2'] }))).toMatchObject({ placements: ps, unplaced: [], changed: [] })
  })
  it('never moves or drops a loaded box', () => {
    const ps = [at('A#1', 0), at('A#2', 500), at('B#1', 500, 0, 500)]
    const r = replanMissing(input(ps, 'A', { confirmed: ['A#1'] }))
    expect(place(r, 'A#1')).toEqual(ps[0])
    expect(place(r, 'A#2')).toBeUndefined()
    expect(r.order[0]).toBe('A#1')
  })
  it('handles the only box and every copy missing', () => {
    expect(replanMissing(input([at('A#1', 0)], 'A')).order).toEqual([])
    expect(replanMissing(input([at('A#1', 0), at('A#2', 500), at('B#1', 1000)], 'A', { count: 2 })).order).toEqual(['B#1'])
  })
  it('uses freed space for a box that had no room', () => {
    const small = { ...ace, length: 500, width: 500, height: 500 }
    const r = replanMissing({ ...input([at('A#1', 0)], 'A'), space: small, unplaced: ['B#1'] })
    expect(r).toMatchObject({ unplaced: [], changed: [], order: ['B#1'] })
  })
  it('does not put a box behind loaded ones', () => {
    // The gap at the cab is closed off by a loaded box, so B must go nearer the door.
    const ps = [at('C#1', 500), at('A#1', 1000), at('B#1', 1000, 0, 500)]
    const narrow = { ...ace, width: 500 }
    const r = replanMissing({ ...input(ps, 'A'), space: narrow, confirmed: ['C#1'], order: ['C#1', 'A#1', 'B#1'] })
    expect(place(r, 'B#1')!.x).toBeGreaterThanOrEqual(500)
    expect(r.liftOver).toEqual([])
  })
})

describe('changedPlaces', () => {
  it('ignores swaps between identical boxes and shifts of a few centimetres', () => {
    expect(changedPlaces([at('A#1', 0), at('A#2', 500)], [at('A#1', 520), at('A#2', 0)])).toEqual([])
    expect(changedPlaces([at('A#1', 0)], [at('A#1', 60)])).toEqual(['A#1'])
  })
})

it('counts what can still be missing', () => {
  expect(notLoaded({ placements: [at('A#1', 0), at('A#2', 500)], unplaced: ['A#3', 'B#1'], confirmed: ['A#1'], sku: 'A' })).toBe(2)
})

describe('stress: 400 seeded part-loads with missing boxes', () => {
  it('both approaches keep the loaded boxes and stay valid after every box', () => {
    const rng = createRng(6)
    const failures: string[] = []
    let worse = 0
    for (let i = 0; i < 400; i++) {
      const space = rng.pick(SPACE_PRESETS.filter((p) => p.kind !== 'container'))
      const lines: LoadLine[] = Array.from({ length: rng.int(2, 8) }, (_, k) => ({ item: { ...rng.pick(CATALOG), sku: `S${k}` }, quantity: rng.int(1, 8) }))
      const its = lines.map((l) => l.item)
      const p = pack(lines, space)
      if (p.placements.length < 2) continue
      const { order } = loadingSequence(p.placements, its, space)
      const confirmed = order.slice(0, rng.int(0, order.length - 1))
      const sku = order[confirmed.length].split('#')[0]
      const base = { placements: p.placements, order, unplaced: p.unplaced, confirmed, items: its, space, sku }
      const count = rng.int(1, notLoaded(base))
      const total = p.placements.length + p.unplaced.length - count
      const c = replanMissing({ ...base, count })
      const a = replanFull({ ...base, count })
      for (const [name, r] of [['C', c], ['A', a]] as const) {
        const fail = (why: string) => failures.push(`${i} ${name}: ${why}`)
        const byId = new Map(r.placements.map((q) => [q.id, q]))
        if (r.placements.length + r.unplaced.length !== total) fail('boxes lost or invented')
        if (new Set([...r.order, ...r.unplaced]).size !== total) fail('repeated ids')
        if (r.order.slice(0, confirmed.length).join() !== confirmed.join()) fail('loaded order changed')
        for (const id of confirmed) if (JSON.stringify(byId.get(id)) !== JSON.stringify(p.placements.find((q) => q.id === id))) fail(`${id} moved`)
        if (r.liftOver.length > 0) fail(`blocked: ${r.liftOver}`)
        for (let n = confirmed.length; n <= r.order.length; n++) {
          const v = validatePlan(r.order.slice(0, n).map((id) => byId.get(id)!), its, space)
          if (!v.valid) { fail(`invalid after ${n}: ${v.violations.find((x) => x.severity === 'error')!.message}`); break }
        }
      }
      if (c.changed.length > a.changed.length) worse++
    }
    expect(failures.slice(0, 8)).toEqual([])
    expect(worse).toBeLessThanOrEqual(4) // rare, not impossible: see docs/replanning.md
  }, 60_000)
})
