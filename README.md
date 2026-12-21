# StackSense 3D

Turns a warehouse dispatch bill into a safer, space-efficient 3D loading plan for Indian goods
vehicles, pallets and containers. Final-year major project; Review 1 is on **9 Jan 2027**.

> Honest claim: StackSense *reduces damage risk using standard loading rules*. It does not
> guarantee safety or simulate road physics; support and load checks are simplified approximations.

## Run it locally (Windows)

You need **Node.js 22 or newer** ([nodejs.org](https://nodejs.org), LTS installer) and **Git**.

In PowerShell:

```powershell
git clone https://github.com/KevinDhyanesh/stacksense-3d.git
cd stacksense-3d
npm install
copy .env.example .env      # optional until Batch 4 (AI bill reading)
npm run dev
```

Open <http://localhost:5173>. `npm run dev` starts two things side by side:

| Process | URL | What it is |
|---|---|---|
| `web` | http://localhost:5173 | Vite + React app |
| `api` | http://localhost:8787 | Local Express API (keeps the AI key out of the browser) |

Vite forwards every `/api/*` request to the local API, so the browser only ever talks to port 5173.
Check the API with <http://localhost:5173/api/health>.

Other commands:

```powershell
npm test          # run the Vitest suite once
npm run test:watch
npm run build     # type-check and production build
npm run lint
```

## Project layout

```
src/
  engine/            Deterministic TypeScript engine (no React)
    types.ts         Data model: items, placements, spaces, violations (mm and kg)
    presets.ts       Vehicle, pallet and container presets (approximate, verified: false)
    geometry.ts      Orientation and box-overlap helpers
    validator.ts     Independent plan validator: every plan must pass it
    validator.test.ts Hand-checked 1 to 4 box tests
    sample.ts        Tiny sample catalog and plan used by the UI until the packer exists
  ui/                React UI pieces (LoadScene: React Three Fiber view)
  components/ui/     shadcn/ui components
  lib/utils.ts       shadcn `cn` helper
server/
  index.ts           Local API server: /api/health, /api/extract (Batch 4)
.env.example         Copy to .env; .env is gitignored
```

Stack: React + TypeScript + Vite, Tailwind CSS v4 + shadcn/ui, React Three Fiber + Drei, Vitest,
Express for the local API. Storage is browser `localStorage` (catalog and saved scenarios).

### Adding shadcn components

`components.json` is set up, so on your machine you can add components as usual:

```powershell
npx shadcn@latest add table dialog input
```

## Coordinate system and units

All lengths are millimetres and all weights kilograms. For every space:

- **x** is the length axis. `x = 0` is the front wall (cab side); `x = length` is the door or tailgate.
- **y** is the width axis. `y = 0` is the left wall.
- **z** is the height axis. `z = 0` is the floor.

A placement's `(x, y, z)` is its corner nearest the origin. An orientation such as `LWH` says which
of the item's own dimensions (Length, Width, Height) lies along x, y and z. Orientations ending in
`H` keep the item upright ("this side up").

## The validator

`validatePlan(placements, catalog, space)` returns `{ valid, violations, stats }`.

| Rule | Severity | Code |
|---|---|---|
| Inside the space | error | `OUT_OF_BOUNDS` |
| No two boxes overlap | error | `OVERLAP` |
| Orientation allowed for the item | error | `ORIENTATION_NOT_ALLOWED` |
| At least 70% of each box's base is supported | error | `INSUFFICIENT_SUPPORT` |
| Total weight within the payload | error | `OVER_PAYLOAD` |
| Weight resting on a box within its crush limit | error | `CRUSH_LIMIT` |
| No non-fragile box directly on a fragile one | error | `NON_FRAGILE_ON_FRAGILE` |
| Heavy box resting on a lighter one | warning | `HEAVY_ON_LIGHT` |
| Centre of gravity near the middle, front to back | warning | `UNBALANCED_LENGTH` |
| Centre of gravity near the middle, side to side | warning | `UNBALANCED_WIDTH` |

**Crush limit.** Weight is pushed down the support graph from the top: each box passes its own
weight plus everything it carries to the boxes directly under it, split in proportion to contact
area. What a box receives is its "load on top", checked against its crush limit.

**Why balance and heavy-on-light are warnings.** A small load in a big truck cannot always sit
in the middle, and a single heavy item on a sturdy lighter carton is often fine. The packer should
still try to avoid both; making them hard errors would reject legitimate plans.

## Space presets (approximate, to verify)

Every preset is marked `verified: false`. Check inner dimensions and payload against the
manufacturer's page before benchmarking. Open-deck vehicle heights are a stacking cap.

| Preset | L × W × H (mm) | Payload (kg) |
|---|---|---|
| Tata Ace | 2520 × 1490 × 1500 | 750 |
| Bada Dost / Chota Hathi class | 2690 × 1640 × 1600 | 1500 |
| 14 ft truck | 4270 × 2100 × 2100 | 3500 |
| 19 ft truck | 5790 × 2290 × 2290 | 7000 |
| Standard pallet | 1200 × 1000 × 1500 cap | 1000 |
| 20 ft container | 5898 × 2352 × 2393 | 28200 |
| 40 ft container | 12032 × 2352 × 2393 | 26700 |

## One-week build plan (22 to 28 Dec 2026)

Each day ends with something that runs. If a day slips, cut Day 6 first.

| Day | Date | Goal | Done when |
|---|---|---|---|
| 1 | Mon 22 Dec | **Setup + validator** | Repo, scaffold, presets, validator with hand-checked tests ✅ |
| 2 | Tue 23 Dec | **Packer** | Greedy extreme-point packer, heavy-low / fragile-top ordering, every result passes the validator, smallest-vehicle suggestion, 1,000 seeded random stress tests with zero failures |
| 3 | Wed 24 Dec | **3D view** | Packer output in React Three Fiber, fragile and heavy colour-coded, utilisation and weight stats |
| 4 | Thu 25 Dec | **Bill to items** | Upload Excel or photo, AI extraction through the local API, catalog match in localStorage, flagged estimates, editable items table |
| 5 | Fri 26 Dec | **Guided loading** | Step-by-step guide, confirm and lock each box |
| 6 | Sat 27 Dec | **Replanning** | Missing-item disruption, full replanning (A) and dependency-aware replanning (C), changed-box count compared |
| 7 | Sun 28 Dec | **Polish** | Dependency graph view, demo script, dry run, backup screenshots |

Assumed defaults (change if needed): one delivery stop per trip; demo bill input is Excel plus a photo.

### Guardrails

1. The validator came first; every packer and replanner output must pass it.
2. Hand-checkable tests with 3 to 4 boxes.
3. Random stress tests: 1,000 random box sets, zero validator failures.
4. Fixed random seeds so plans and benchmarks are reproducible.
5. Inspect plans in 3D for floating or clipping boxes.
