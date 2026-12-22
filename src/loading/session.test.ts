import { describe, expect, it } from 'vitest'
import { getPreset, loadingSequence, pack, replanMisplaced, whereItStands } from '@/engine'
import { CATALOG, SAMPLE_LOAD } from '@/engine/sample'
import { applyMisplaced, applyMissing, confirmBox, isDone, loadSession, mayBeMissing, nextBox, partLoad, planWithout, saveSession, SESSION_KEY, startSession, undoLast, type LoadingSession } from './session'

const ace = getPreset('tata-ace')
const start = () => startSession({ loadName: 'bill.xlsx', space: ace, lines: SAMPLE_LOAD, plan: pack(SAMPLE_LOAD, ace) })
const memory = (initial?: string) => {
  const data = new Map<string, string>(initial === undefined ? [] : [[SESSION_KEY, initial]])
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  }
}
const savedWith = (change: (s: LoadingSession) => unknown) => memory(JSON.stringify(change(start())))

describe('confirm and lock', () => {
  it('starts at the first box of the loading order', () => {
    const s = start()
    expect(s.order).toEqual(loadingSequence(s.placements, CATALOG, ace).order)
    expect(nextBox(s)).toBe(s.order[0])
    expect(s.confirmed).toBe(0)
  })
  it('moves on only when the box being shown is confirmed', () => {
    const s = start()
    expect(nextBox(confirmBox(s, s.order[0]))).toBe(s.order[1])
    expect(confirmBox(s, s.order[1])).toBe(s) // not its turn
    const one = confirmBox(s, s.order[0])
    expect(confirmBox(one, s.order[0])).toBe(one) // already locked
  })
  it('never moves a box', () => {
    const s = start()
    expect(confirmBox(s, s.order[0]).placements).toBe(s.placements)
  })
  it('undoes one box at a time and stops at the start', () => {
    const s = start()
    expect(undoLast(confirmBox(s, s.order[0]))).toEqual(s)
    expect(undoLast(s)).toBe(s)
  })
  it('is done after the last box', () => {
    let s = start()
    for (const id of s.order) {
      expect(isDone(s)).toBe(false)
      s = confirmBox(s, id)
    }
    expect(isDone(s)).toBe(true)
    expect(nextBox(s)).toBeNull()
  })
})

describe('a missing box', () => {
  const report = (s: LoadingSession, count: number) => applyMissing(s, s.placements.find((p) => p.id === nextBox(s))!.sku, count, planWithout(s, ace, count))
  it('goes on with one box fewer and keeps what is loaded', () => {
    let s = start()
    for (const id of s.order.slice(0, 5)) s = confirmBox(s, id)
    const r = report(s, 1)
    expect(r.order).toHaveLength(s.order.length - 1)
    expect(r.order.slice(0, 5)).toEqual(s.order.slice(0, 5))
    expect(r.confirmed).toBe(5)
    expect(r.lines.reduce((n, l) => n + l.quantity, 0)).toBe(s.lines.reduce((n, l) => n + l.quantity, 0) - 1)
  })
  it('adds up reports of the same product and can be saved', () => {
    const s = start()
    const twice = report(report(s, 1), 1)
    expect(twice.missing).toEqual([{ sku: s.placements.find((p) => p.id === nextBox(s))!.sku, count: 2 }])
    const storage = memory()
    saveSession(twice, storage)
    expect(loadSession(storage)).toEqual({ session: twice, lost: false })
  })
  it('can go down to an empty load', () => {
    let s = start()
    while (!isDone(s)) s = report(s, mayBeMissing(s, ace))
    expect(s.order).toEqual([])
  })
})

it('locks a misplaced box where it is, through undo and a refresh', () => {
  const s = start()
  const id = nextBox(s)!
  const planned = s.placements.find((p) => p.id === id)!
  const spot = whereItStands(partLoad(s, ace), id, { x: planned.x + 300, y: planned.y + 200, on: 'floor', orientation: planned.orientation })
  if (!('placement' in spot)) throw new Error(spot.problem)
  const moved = applyMisplaced(s, replanMisplaced(partLoad(s, ace), spot.placement))
  expect(moved.confirmed).toBe(1)
  expect(moved.placements).toContainEqual(spot.placement)
  expect(nextBox(undoLast(moved))).toBe(id)
  for (const state of [moved, undoLast(moved)]) {
    const storage = memory()
    saveSession(state, storage)
    expect(loadSession(storage)).toEqual({ session: state, lost: false })
  }
})

describe('saved progress', () => {
  it('comes back exactly as it was', () => {
    const storage = memory()
    const s = confirmBox(start(), start().order[0])
    expect(saveSession(s, storage)).toBe(true)
    expect(loadSession(storage)).toEqual({ session: s, lost: false })
  })
  it('opens progress saved before missing boxes could be reported', () => {
    expect(loadSession(savedWith((s) => ({ ...s, missing: undefined })))).toEqual({ session: start(), lost: false })
  })
  it('is cleared when loading ends', () => {
    const storage = memory()
    saveSession(start(), storage)
    saveSession(null, storage)
    expect(loadSession(storage)).toEqual({ session: null, lost: false })
  })
  it.each<[string, ReturnType<typeof memory>]>([
    ['broken text', memory('{"confirmed":')],
    ['another shape', memory('[1,2]')],
    ['an unknown vehicle', savedWith((s) => ({ ...s, spaceId: 'gone' }))],
    ['a product that is missing', savedWith((s) => ({ ...s, lines: s.lines.slice(1) }))],
    ['a count beyond the plan', savedWith((s) => ({ ...s, confirmed: 999 }))],
    ['half a box confirmed', savedWith((s) => ({ ...s, confirmed: 1.5 }))],
    ['a box moved outside the vehicle', savedWith((s) => ({ ...s, placements: s.placements.map((p, i) => (i ? p : { ...p, x: 99999 })) }))],
    ['a position that is not a number', savedWith((s) => ({ ...s, placements: s.placements.map((p, i) => (i ? p : { ...p, x: null })) }))],
    ['a left-out box of an unknown product', savedWith((s) => ({ ...s, unplaced: ['GONE#1'] }))],
    ['a left-out box that is also in the load', savedWith((s) => ({ ...s, unplaced: [s.order[0]] }))],
    ['an order that repeats a box', savedWith((s) => ({ ...s, order: s.order.map(() => s.order[0]) }))],
    ['an order in which a box floats', savedWith((s) => ({ ...s, order: [...s.placements].sort((a, b) => b.z - a.z).map((p) => p.id), confirmed: 1 }))],
  ])('is dropped, and says so, when it holds %s', (_, storage) => {
    expect(loadSession(storage)).toEqual({ session: null, lost: true })
  })
  it('survives a browser that blocks storage', () => {
    const blocked = { getItem: () => { throw new Error('no') }, setItem: () => { throw new Error('no') }, removeItem: () => { throw new Error('no') } }
    expect(loadSession(blocked)).toEqual({ session: null, lost: false })
    expect(saveSession(start(), blocked)).toBe(false)
  })
})
