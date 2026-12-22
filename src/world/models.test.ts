import { Box3, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { SPACE_PRESETS } from '@/engine'
import { S } from '@/ui/scene'
import { buildModel, mergeModel } from './models'

describe.each(SPACE_PRESETS.map((s) => [s.name, s] as const))('model of the %s', (_name, space) => {
  const model = buildModel(space)
  const boxes = model.pieces.map((p) => new Box3().setFromBufferAttribute(p.geometry.getAttribute('position') as never))

  it('leaves the whole loading space free', () => {
    const e = 0.0005
    const free = new Box3(new Vector3(e, e, e), new Vector3(space.length * S - e, space.height * S - e, space.width * S - e))
    expect(model.pieces.filter((_, i) => boxes[i].intersectsBox(free)).map((p, i) => `${p.finish} ${i}`)).toEqual([])
  })
  it('stands on the ground', () => {
    const lowest = Math.min(...boxes.map((b) => b.min.y))
    expect(lowest).toBeCloseTo(-model.ground, 2)
  })
  it('is as wide on the left as on the right', () => {
    const all = boxes.reduce((a, b) => a.union(b), new Box3())
    expect(all.min.z + all.max.z).toBeCloseTo(space.width * S, 1)
  })
  it('merges into few shapes, with real numbers only', () => {
    const { faces, lines } = mergeModel(model)
    expect(faces.length).toBeLessThanOrEqual(7)
    for (const g of [...faces.map((f) => f.geometry), lines]) {
      expect(g.getAttribute('position').count).toBeGreaterThan(0)
      expect([...g.getAttribute('position').array].every(Number.isFinite)).toBe(true)
    }
  })
})
