/**
 * Compares replanning approaches A (plan everything not loaded again) and C (follow the dependencies)
 * on the same seeded loads. Run with: npm run bench:replan
 */
import { getPreset, loadingSequence, pack, replanFull, replanMisplaced, replanMisplacedFull, replanMissing, uniqueOrientations, validatePlan, whereItStands, type Box, type ItemType, type LoadLine, type PartLoad, type Placement, type Replan } from '../src/engine'
import { createRng } from '../src/engine/random'
import { CATALOG } from '../src/engine/sample'
import { toBox } from '../src/engine/geometry'

const LOADS = 500
let rng = createRng(2027)
let skipped = 0
const vehicles = ['tata-ace', 'bada-dost', 'truck-14ft'].map(getPreset)

interface Row { changed: number; lost: number; out: number; errors: number; tried: number; ms: number; used: number }
interface Case { a: Row; c: Row; noise: number; left: number; supports: boolean; widened: number }

function collect(kind: 'missing' | 'misplaced'): Case[] {
rng = createRng(2027)
const cases: Case[] = []
while (cases.length < LOADS) {
  const space = rng.pick(vehicles)
  const lines: LoadLine[] = []
  for (const item of Array.from({ length: rng.int(4, 9) }, () => rng.pick(CATALOG))) {
    if (!lines.some((l) => l.item.sku === item.sku)) lines.push({ item, quantity: rng.int(1, 8) })
  }
  const items = lines.map((l) => l.item)
  const plan = pack(lines, space)
  if (plan.placements.length < 15) continue
  const { order } = loadingSequence(plan.placements, items, space)
  const confirmed = order.slice(0, rng.int(0, order.length - 2))
  const missing = plan.placements.find((p) => p.id === order[confirmed.length])!
  const input = { placements: plan.placements, order, unplaced: plan.unplaced, confirmed, items, space, sku: missing.sku, count: 1 }
  const at = kind === 'misplaced' ? wrongPlace(input, missing.id) : null
  if (kind === 'misplaced' && !at) { skipped++; continue }

  const measure = (run: () => Replan): [Row, Replan] => {
    const start = performance.now()
    const r = run()
    const ms = performance.now() - start
    const v = validatePlan(r.placements, items, space)
    return [{ changed: r.changed.length, lost: r.lost.length, out: r.unplaced.length, errors: v.violations.filter((x) => x.severity === 'error').length, tried: r.tried, ms, used: v.stats.volumeUtilisation }, r]
  }
  const [a] = measure(() => (at ? replanMisplacedFull(input, at) : replanFull(input)))
  const [c, result] = measure(() => (at ? replanMisplaced(input, at) : replanMissing(input)))
  // Control: what A changes when nothing is missing, so is not caused by the missing box.
  const noise = replanFull({ ...input, count: 0 }).changed.length
  cases.push({ a, c, noise, left: order.length - confirmed.length - 1, supports: carries(missing.id, items, plan.placements), widened: result.widened })
}
return cases
}

/** A place where the box is safe but not planned: anywhere in the free space, as measured by hand. */
function wrongPlace(load: PartLoad, id: string): Placement | null {
  const planned = load.placements.find((p) => p.id === id)!
  const item = load.items.find((i) => i.sku === planned.sku)!
  for (let t = 0; t < 40; t++) {
    const place = whereItStands(load, id, {
      x: rng.int(0, load.space.length / 10) * 10, y: rng.int(0, load.space.width / 10) * 10,
      on: rng.chance(0.5) ? 'floor' : 'boxes', orientation: rng.pick(uniqueOrientations(item)),
    })
    if ('placement' in place && Math.max(Math.abs(place.placement.x - planned.x), Math.abs(place.placement.y - planned.y), Math.abs(place.placement.z - planned.z)) > 100) return place.placement
  }
  return null
}

function carries(id: string, items: ItemType[], placements: Parameters<typeof validatePlan>[0]) {
  const boxes = new Map<string, Box>(placements.map((p) => [p.id, toBox(p, items.find((i) => i.sku === p.sku)!)]))
  const b = boxes.get(id)!
  return [...boxes.values()].some((o) => Math.abs(o.z - b.z - b.dz) < 1 && o.x < b.x + b.dx && b.x < o.x + o.dx && o.y < b.y + b.dy && b.y < o.y + o.dy)
}

const touched = (r: Row) => r.changed + r.lost
const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length
function table(title: string, rows: Case[]) {
  const col = (pick: (r: Row) => number, digits: number) => [mean(rows.map((r) => pick(r.a))).toFixed(digits), mean(rows.map((r) => pick(r.c))).toFixed(digits)]
  const line = (name: string, [a, c]: (string | number)[]) => console.log(`| ${name} | ${a} | ${c} |`)
  console.log(`\n**${title}** (${rows.length} cases, on average ${mean(rows.map((r) => r.left)).toFixed(1)} boxes still to load)\n`)
  console.log('| Per case, on average | A: full | C: dependency-aware |\n|---|---|---|')
  line('Boxes that change place', col((r) => r.changed, 2))
  line('Boxes that lose their place', col((r) => r.lost, 3))
  line('Boxes left out, with those that never had room', col((r) => r.out, 3))
  line('Space used (%)', col((r) => r.used * 100, 2))
  line('Positions tried', col((r) => r.tried, 0))
  line('Time (ms)', col((r) => r.ms, 2))
  line('Cases where nothing changes (%)', [rows.filter((r) => touched(r.a) === 0), rows.filter((r) => touched(r.c) === 0)].map((x) => ((100 * x.length) / rows.length).toFixed(0)))
  line('Rule errors, all cases', [rows.reduce((s, r) => s + r.a.errors, 0), rows.reduce((s, r) => s + r.c.errors, 0)])
  console.log(`\nC left out fewer boxes than A in ${rows.filter((r) => r.c.out < r.a.out).length} cases and more in ${rows.filter((r) => r.c.out > r.a.out).length}.`)
  console.log(`C changed fewer boxes in ${rows.filter((r) => r.c.changed < r.a.changed).length}, the same in ${rows.filter((r) => r.c.changed === r.a.changed).length}, more in ${rows.filter((r) => r.c.changed > r.a.changed).length}.`)
  const by = (share: number) => rows.filter((r) => r.widened === share).length
  console.log(`C planned again only the affected boxes in ${by(0)} cases, also the last 25% of the others in ${by(0.25)}, 50% in ${by(0.5)}, 75% in ${by(0.75)}, and fell back to A in ${by(1)}.`)
}
for (const kind of ['missing', 'misplaced'] as const) {
  const cases = collect(kind)
  console.log(`\n### ${kind === 'missing' ? 'One box is missing' : 'One box is put in the wrong place'}`)
  table('All cases', cases)
  if (kind === 'misplaced') console.log(`\n${skipped} more loads were skipped because 40 random tries found no safe wrong place.`)
  if (kind === 'missing') {
    console.log(`\nControl: with nothing missing, A changes ${mean(cases.map((c) => c.noise)).toFixed(2)} boxes on average.`)
    table('Something rested on the missing box', cases.filter((c) => c.supports))
  }
  table('Something had to move or lost its place even with C', cases.filter((c) => touched(c.c) > 0))
}
