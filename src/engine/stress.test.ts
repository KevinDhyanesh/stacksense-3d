import { describe, expect, it } from 'vitest'
import { pack, type LoadLine } from './packer'
import { SPACE_PRESETS } from './presets'
import { createRng, type Rng } from './random'
import { ALL_ORIENTATIONS, UPRIGHT_ORIENTATIONS, type ItemType } from './types'
import { validatePlan } from './validator'

/** A random load of 1 to 8 SKUs, 1 to 40 boxes in all, sized like dispatch cartons and sacks. */
function randomLoad(rng: Rng, setNo: number): LoadLine[] {
  const skus = rng.int(1, 8)
  const lines: LoadLine[] = []
  for (let s = 0; s < skus; s++) {
    const fragile = rng.chance(0.2)
    const weight = rng.int(1, 60)
    const item: ItemType = {
      sku: `S${setNo}-${s}`,
      name: `random ${s}`,
      length: rng.int(10, 80) * 10,
      width: rng.int(10, 60) * 10,
      height: rng.int(10, 60) * 10,
      weight,
      fragile,
      crushLimit: fragile ? rng.int(0, 15) : rng.int(20, 400),
      allowedOrientations: rng.chance(0.5) ? [...UPRIGHT_ORIENTATIONS] : [...ALL_ORIENTATIONS],
    }
    lines.push({ item, quantity: rng.int(1, 6) })
  }
  return lines
}

describe('stress: packer output always passes the validator', () => {
  it('1,000 seeded random loads, zero validator errors', () => {
    const rng = createRng(20261222)
    const failures: string[] = []
    let boxesPlaced = 0
    for (let i = 0; i < 1000; i++) {
      const space = rng.pick(SPACE_PRESETS.filter((p) => p.kind !== 'container')) // containers are slow and rarely full
      const lines = randomLoad(rng, i)
      const r = pack(lines, space)
      boxesPlaced += r.placements.length
      const v = validatePlan(r.placements, lines.map((l) => l.item), space)
      if (!v.valid) {
        failures.push(`set ${i} (${space.id}): ${v.violations.filter((x) => x.severity === 'error').map((x) => x.message).join('; ')}`)
      }
      // Every box is either placed or reported unplaced, never lost.
      const total = lines.reduce((s, l) => s + l.quantity, 0)
      if (r.placements.length + r.unplaced.length !== total) failures.push(`set ${i}: boxes lost`)
    }
    expect(failures.slice(0, 5)).toEqual([])
    expect(boxesPlaced).toBeGreaterThan(5000)
  }, 120_000)
})
