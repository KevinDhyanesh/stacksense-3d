import { describe, expect, it } from 'vitest'
import { overlap1D, toBox } from './geometry'
import { pack, type LoadLine } from './packer'
import { getPreset, SPACE_PRESETS } from './presets'
import { createRng } from './random'
import { CATALOG, SAMPLE_LOAD } from './sample'
import { loadingSequence } from './sequence'
import type { ItemType, Placement } from './types'
import { validatePlan } from './validator'

const cube: ItemType = { sku: 'C', name: 'cube', length: 500, width: 500, height: 500, weight: 10, fragile: false, crushLimit: 100, allowedOrientations: ['LWH'] }
const at = (id: string, x: number, y = 0, z = 0): Placement => ({ id, sku: 'C', x, y, z, orientation: 'LWH' })
const ace = getPreset('tata-ace')
const order = (ps: Placement[], space = ace) => loadingSequence(ps, [cube], space).order

describe('loadingSequence', () => {
  it('loads from the cab to the door', () => {
    expect(order([at('door', 1000), at('cab', 0), at('mid', 500)])).toEqual(['cab', 'mid', 'door'])
  })
  it('puts the box underneath first', () => {
    expect(order([at('top', 0, 0, 500), at('bottom', 0)])).toEqual(['bottom', 'top'])
  })
  it('finishes a stack at the cab before a box that would block it', () => {
    expect(order([at('low', 0), at('blocker-low', 500), at('blocker-high', 500, 0, 500), at('high', 0, 0, 500)])).toEqual(['low', 'high', 'blocker-low', 'blocker-high'])
  })
  it('works on a pallet, where every side is open', () => {
    expect(order([at('b', 500), at('a', 0), at('a2', 0, 0, 500)], getPreset('pallet-standard'))[0]).toBe('a')
  })
  it('gives the same answer however the placements are listed', () => {
    const ps = [at('a', 0), at('b', 0, 500), at('c', 500), at('d', 0, 0, 500)]
    expect(order([...ps].reverse())).toEqual(order(ps))
  })
  it('handles an empty plan', () => {
    expect(order([])).toEqual([])
  })
})

/** Checks an order the slow, obvious way. */
function problems(ps: Placement[], items: ItemType[], space: typeof ace, seq: ReturnType<typeof loadingSequence>): string[] {
  const item = new Map(items.map((i) => [i.sku, i]))
  const box = new Map(ps.map((p) => [p.id, toBox(p, item.get(p.sku)!)]))
  const byId = new Map(ps.map((p) => [p.id, p]))
  const out: string[] = []
  if (new Set(seq.order).size !== ps.length || seq.order.length !== ps.length) out.push('not every box exactly once')
  seq.order.forEach((id, n) => {
    const b = box.get(id)!
    const blocked = space.kind !== 'pallet' && seq.order.slice(0, n).some((other) => {
      const o = box.get(other)!
      return o.x >= b.x + b.dx - 0.5 && overlap1D(o.y, o.y + o.dy, b.y, b.y + b.dy) > 0.5 && overlap1D(o.z, o.z + o.dz, b.z, b.z + b.dz) > 0.5
    })
    if (blocked !== seq.liftOver.includes(id)) out.push(`${id} blocked=${blocked} but reported ${!blocked}`)
  })
  // Loading can stop at any moment, so every part-load has to be sound too.
  for (const share of [0.25, 0.5, 0.75]) {
    const part = seq.order.slice(0, Math.ceil(seq.order.length * share)).map((id) => byId.get(id)!)
    if (!validatePlan(part, items, space).valid) out.push(`part-load ${share} is not valid`)
  }
  return out
}

describe('loadingSequence on packed loads', () => {
  it('gives the sample load a clean order', () => {
    const r = pack(SAMPLE_LOAD, ace)
    const seq = loadingSequence(r.placements, CATALOG, ace)
    expect(problems(r.placements, CATALOG, ace, seq)).toEqual([])
    expect(seq.liftOver).toEqual([])
  })

  it('500 seeded loads of catalog goods: supports first, never blocked', () => {
    const rng = createRng(5)
    const spaces = SPACE_PRESETS.filter((p) => p.kind !== 'container')
    const failures: string[] = []
    let lifted = 0
    let packerBlocked = 0
    for (let i = 0; i < 500; i++) {
      const space = rng.pick(spaces)
      const lines: LoadLine[] = Array.from({ length: rng.int(1, 7) }, (_, k) => ({ item: { ...rng.pick(CATALOG), sku: `S${k}` }, quantity: rng.int(1, 8) }))
      const items = lines.map((l) => l.item)
      const r = pack(lines, space)
      const seq = loadingSequence(r.placements, items, space)
      failures.push(...problems(r.placements, items, space, seq).map((p) => `load ${i}: ${p}`))
      lifted += seq.liftOver.length
      if (problems(r.placements, items, space, { order: r.order, liftOver: [] }).length > 0) packerBlocked++
    }
    expect(failures.slice(0, 5)).toEqual([])
    expect(lifted).toBe(0)
    // Shows why the packer's own order is not good enough.
    expect(packerBlocked).toBeGreaterThan(0)
    console.log(`packer order blocked in ${packerBlocked} of 500 loads`)
  }, 60_000)
})
