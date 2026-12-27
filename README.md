<p align="center">
  <a href="https://stacksense-3d.vercel.app"><img src="docs/images/start-page.png" alt="StackSense 3D start page: a purple blueprint world with a loaded Tata Ace" width="100%"/></a>
</p>

# StackSense 3D

**From dispatch bill to loaded truck.** StackSense reads a warehouse bill, works out where every box should go,
shows it in 3D and guides the loader one box at a time. Built for Indian goods vehicles, pallets and containers.

### [Try the live demo](https://stacksense-3d.vercel.app)

<p align="center">
  <img src="docs/images/demo.webp" alt="35-second clip: pick a demo bill, check it, build the 3D plan, load box by box, report two missing boxes and get a new plan" width="100%"/>
  <br/><sub>The demo website in 35 seconds: a demo bill, the 3D plan, guided loading, and a new plan when two boxes are missing. <a href="docs/images/demo.mp4">Watch it as a video</a></sub>
</p>

> **This is a demo and a work in progress.** It is my final-year major project and is still being built and tested.
> Vehicle sizes are approximate and some box sizes are estimates, so please don't load a real truck from it yet.

**On this page:** [What it does](#what-it-does) · [Results](#results-so-far) · [Status](#status) ·
[Run it locally](#run-it-locally-windows) · [Demo website](#demo-website) · [Project layout](#project-layout) ·
[How it works](#how-it-works) · [Testing](#testing)

## What it does

| | |
|---|---|
| <img src="docs/images/check-bill.png" alt="The Check the bill table, with doubtful lines waiting for a check"/> | **Reads the bill.** Upload Excel, CSV, a PDF or a photo. Each line is matched to a product, and anything doubtful waits for your check. |
| <img src="docs/images/demo-bills.png" alt="The folder of demo bills: grocery shop, dairy depot, electronics showroom, sweet stall, big wholesale order and tricky bill"/> | **Works without a bill of your own.** Pick one of six made-up bills, from a light sweet order to a 134-box wholesale order. |
| <img src="docs/images/plan.png" alt="A planned Tata Ace load in 3D, coloured by heavy, fragile and other boxes"/> | **Plans the load.** Heavy boxes go low, fragile ones on top, and the weight sits near the middle. A separate checker tests every plan. |
| <img src="docs/images/loading-guide.png" alt="The loading guide at step 12 of 36, with the next box highlighted"/> | **Guides the loader.** One box at a time: what it is, where it goes and which way it faces. Progress is kept after a refresh. |
| <img src="docs/images/replan.png" alt="Two missing bags: 3 boxes change place, against 28 when planning again"/> | **Replans when something goes wrong.** A box is missing or in the wrong place? It changes as little as possible, and loaded boxes stay put. |
| <img src="docs/images/container.png" alt="The same load in a 20 ft container"/> | **Fits different spaces.** Four goods vehicles, a pallet, and 20 ft and 40 ft containers. |

## Results so far

Boxes that change place when one box goes wrong, averaged over 500 computer-made cases each:

| | Plan everything again | StackSense |
|---|---|---|
| A box is missing | 5.78 | **0.06** |
| A box is in the wrong place | 9.16 | **3.73** |

Every plan is tested by a checker written separately from the planner. 1,000 random loads gave no rule errors, and the
project has over 300 automated tests. The replanning trade-offs and limits are in [docs/replanning.md](docs/replanning.md).

## Status

- [x] Load planner, plan checker and 3D view
- [x] Bill reading and product matching
- [x] Step-by-step loading guide
- [x] Replanning for missing and misplaced boxes
- [x] Public demo website (Excel, CSV and the six demo bills; AI photo reading runs only in the local app)
- [x] A backup 3D view for browsers without WebGL
- [ ] Measure real vehicles and check the sizes
- [ ] Test with photos of real printed bills
- [ ] Test on real phones in a warehouse

StackSense *reduces damage risk using standard loading rules*. It does not guarantee safety or simulate road physics;
support and load checks are simplified approximations.

**Built with** React, TypeScript, Vite, Three.js (React Three Fiber), Tailwind CSS, Express, Google Gemini and Vitest.

## Run it locally (Windows)

You need **Node.js 22 or newer** ([nodejs.org](https://nodejs.org), LTS installer) and **Git**.

In PowerShell:

```powershell
git clone https://github.com/KevinDhyanesh/stacksense-3d.git
cd stacksense-3d
npm install
copy .env.example .env      # add your Gemini key here for photo and PDF bills (Excel works without it)
npm run dev
```

Open <http://localhost:5173> and press **Try the demo**. No account is needed. `npm run dev` starts two things side by side:

| Process | URL | What it is |
|---|---|---|
| `web` | http://localhost:5173 | Vite + React app |
| `api` | http://localhost:8787 | Local Express API (keeps the AI key out of the browser) |

Vite forwards every `/api/*` request to the local API, so the browser only ever talks to port 5173.
Check the API with <http://localhost:5173/api/health>.

## Signing in

`npm run dev` opens the app without accounts. For a warehouse with a crew, start it with `npm run dev:signin` instead.
Either way, the local server only answers pages opened on this computer.

The first person to open the app creates the manager account. A manager can then add the rest of the crew
with **Add crew**. Accounts are kept in `.stacksense-3d\users.json` in your Windows user folder, on this
computer only and outside the project, so they are never served to a browser or put on GitHub.
Passwords are stored as salted scrypt hashes, and a sign-in lasts 12 hours. If someone forgets their
password, the manager removes them and adds them again. If the manager forgets the
password, stop the app, delete that file and create the accounts again. Bills, products and loading progress are not affected.

Other commands:

```powershell
npm test          # run the Vitest suite once
npm run test:watch
npm run build     # type-check and production build
npm run lint
npm run bench:replan   # compare the two ways of replanning
```

## Demo website

`npm run build:demo` builds a public version into `dist` with no server, AI key or accounts: Excel and CSV bills,
planning, loading and replanning all run in the visitor's browser. The demo bill pictures show saved readings.
Vercel uses this build (see `vercel.json`). Never add the AI key to Vercel: the demo does not use it.

## Project layout

```
src/
  engine/            Deterministic TypeScript engine (no React)
    types.ts         Data model: items, placements, spaces, violations (mm and kg)
    presets.ts       Vehicle, pallet and container presets (approximate, verified: false)
    geometry.ts      Orientation and box-overlap helpers
    validator.ts     Independent plan validator: every plan must pass it
    validator.test.ts Hand-checked 1 to 4 box tests
    packer.ts        Greedy extreme-point packer
    sequence.ts      Order to load a plan in
    replan.ts        New plan when a box is missing
    misplaced.ts     New plan when a box is put in the wrong place
    suggest.ts       Smallest space that takes the whole load
    random.ts        Seeded random generator (mulberry32)
    packer.test.ts   Hand-checked packer cases
    stress.test.ts   1,000 seeded random loads; every plan must pass the validator
    sample.ts        Loads the product catalog and defines the sample dispatch
    catalog.test.ts  Catalog shape, and the sample and all-SKU loads pack with no errors
  data/catalog.json  118-SKU product catalog (see docs/catalog.md for every source)
  bill/
    readFile.ts, rows.ts   Bill file to goods lines (Excel and CSV in the browser, photo and PDF through the API)
    match.ts               Goods line to catalog product
    boxes.ts               Billed quantity to number of boxes
    review.ts              Rules of the "Check the bill" table
    store.ts               Products and wordings learned from bills (localStorage)
    demoBills.ts, demo-bills.json  The six demo bills and their saved readings
  loading/
    session.ts       Confirm, lock, undo, missing and misplaced boxes, saved progress
    describe.ts      Each loading step in words
  App.tsx, Root.tsx  The main screen, and the switch between it and the start page
  demo.ts            Which build this is: demo website, no sign-in or sign-in
  auth/client.ts     Calls the accounts API
  fonts/             Zen Dots and Jura, both under the SIL Open Font License
  world/
    models.ts        3D models of the vehicles, containers and pallet, built from each preset's size
    ModelView.tsx    Draws a model line by line, then solid
    Blueprint.tsx    Moving grid, stars and the glow that follows the cursor
    Boxes.tsx        Boxes that slide in through the door
    StartScene.tsx   The 3D world of the start page
    soft.ts, SoftCanvas.tsx  Small 3D renderer in plain code, for browsers without WebGL
  ui/
    StartPage.tsx, AccountMenu.tsx  Start page, sign-in, adding crew
    DemoBills.tsx    The folder of demo bills
    BillReview.tsx   The "Check the bill" table
    LoadingGuide.tsx, MissingPanel.tsx, MisplacedPanel.tsx, PlanChanges.tsx  The loading guide
    LoadScene.tsx    React Three Fiber view: colour coding, hover details, step numbers, centre of gravity
    SoftLoadScene.tsx  The same view for browsers without WebGL (SceneBoundary.tsx switches to it)
    StatsPanel.tsx   Weight, volume and balance bars
    colours.ts       Heavy / fragile / other colours (heavy = 25 kg or more)
  components/ui/     shadcn/ui components
  lib/utils.ts       shadcn `cn` helper
public/samples/      Excel sample and the demo bill pictures
scripts/
  bench-replan.ts    Comparison of the two replanning approaches
  make-demo-bills.cjs  Draws the demo bill pictures
docs/
  replanning.md            Results of that comparison
  catalog.md, catalog.csv  Where every catalog number came from
  design/            Design notes and plans for each part
  images/            Screenshots on this page
server/
  index.ts, app.ts   Local API server: /api/health, /api/extract, /api/estimate
  auth.ts            Accounts and sign-in: /api/auth
  ai/                AI provider interface, the Gemini provider, answer checking
.env.example         Copy to .env; .env is gitignored
```

Bills, products and loading progress are stored in the browser's `localStorage`.

### Adding shadcn components

`components.json` is set up, so on your machine you can add components as usual:

```powershell
npx shadcn@latest add table dialog input
```

## How it works

### Coordinate system and units

All lengths are millimetres and all weights kilograms. For every space:

- **x** is the length axis. `x = 0` is the front wall (cab side); `x = length` is the door or tailgate.
- **y** is the width axis. `y = 0` is the left wall.
- **z** is the height axis. `z = 0` is the floor.

A placement's `(x, y, z)` is its corner nearest the origin. An orientation such as `LWH` says which
of the item's own dimensions (Length, Width, Height) lies along x, y and z. Orientations ending in
`H` keep the item upright ("this side up").

### The validator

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

### The packer

`pack(lines, space)` takes load lines (`{ item, quantity }`) and returns
`{ placements, unplaced, order }`. `order` is the order the packer worked in. The order to load in comes from
`loadingSequence` (see [Guided loading](#guided-loading)).

1. **Order the boxes.** Sturdy boxes before fragile ones; within each group heavier first, then
   larger base. This is what puts heavy items low and fragile items on top.
2. **Try every extreme point.** Extreme points are the corners left by boxes already placed:
   in front of, beside and on top of each one, starting from the front-left floor corner. Each box
   is tried at every point in every allowed orientation.
3. **Keep only feasible spots.** The same rules as the validator: inside the space, no overlap, at
   least 70% support, no sturdy box on a fragile one, every crush limit underneath (weight is pushed
   down the support graph by contact area), and the payload.
4. **Pick the lowest spot**, then the frontmost, then the leftmost, then the flattest orientation.
5. **Centre the load.** Slide the whole load along the floor so its centre of gravity is as close to
   the middle as the walls allow. Every box moves by the same amount, so every contact is kept.

`suggestSmallestSpace(lines, { kind: 'vehicle' })` tries presets from smallest to largest and returns
the first one where every box fits in a valid plan.

The stress test packs 1,000 seeded random loads into random vehicles and the pallet and requires zero
validator errors. To check that the test can fail, a packer run with a looser support rule (20%)
fails the validator on some loads, as it should.

### The 3D view

- **Colours:** magenta for heavy boxes (25 kg or more), amber for fragile, violet for the rest. The box
  to load now, and the latest box when stepping through the load, are mint.
- **Models** fit the preset's loading size exactly. What is outside the loading space (cab, wheels) is
  approximate and not a copy of a real model. The container wall nearest to you is left out so the load stays visible.
- **Hover a box** to see its name, step number, weight, size as placed, and how much weight rests on
  it against its crush limit.
- **Loading step slider** shows the load being built box by box in loading order. Tick
  *Step numbers* to label every box.
- **Centre of gravity** is the white dot (with a ring on the floor below it). The panel shows how far
  it is from the middle, against the preset's limits.
- The cab is at the front. The door or tailgate is the far end.
- **No 3D in the browser?** WebGL is the normal view. Where it is switched off or stops working, the app draws the
  same vehicle and boxes in plain code, without the motion. You can still turn it, zoom and point at a box.
  If WebGL stops while the app is open, the normal view comes back once WebGL does.

### Guided loading

**Start loading** turns the plan into one step at a time: which box, what it stands on, how far from the front
and the nearer side, and which way it faces. **Placed, next box** locks it; **Undo last** takes it back.
Bill, quantities and vehicle are locked until loading is finished or stopped.

- **Loading order** (`src/engine/sequence.ts`). A box comes after everything it rests on, and before any box
  that would stand between its place and the door. After that, front to door, bottom to top, left to right.
  A pallet is open on every side, so there only the first rule applies.
  In 500 seeded loads across every preset no box was blocked, and the load passed the validator after every single box.
- **Progress** is saved in this browser after every box, so a refresh carries on at the same step. It holds the
  placements themselves, so the plan cannot change under a load. Damaged progress is dropped with a message.

### When something goes wrong while loading

**This box is missing** in the loading guide shows what would change before anything does: which boxes get a
new place, what no longer fits, and what now does. Loaded boxes never move.

**I put it somewhere else** asks where the box really is and shows it there in 3D. An impossible or unsafe place is
refused with the reason. Otherwise the box is locked where it is and the rest is planned around it. For an earlier box, use
**Undo last** first.

`replanMissing` (`src/engine/replan.ts`) follows the "rests on" links up from the gap and plans again the
boxes that lost their support, and more only when one of those finds no place. `replanMisplaced` (`src/engine/misplaced.ts`) also re-places what the box collides with or shuts in.
In 500 seeded cases each, they changed 0.06 and 3.73 boxes on average, against 5.78 and 9.16 for planning everything
not loaded again, with nearly the same space used. Method, results and limits: [docs/replanning.md](docs/replanning.md).
Run the comparison with `npm run bench:replan`.

### Product catalog

`src/data/catalog.json` holds 118 real Indian SKUs (Samsung appliances, dairy and food shippers from
published dairy-federation tenders, staples, general cartons) in the engine's item format. Most sizes come
from manufacturer pages or published tenders. Fragility, orientation and crush limits are rule-based estimates. Items with
`estimated: true` have an estimated size or weight. See [docs/catalog.md](docs/catalog.md).

### From bill to load

1. **Upload a bill.** `.xlsx` and `.csv` are read in the browser and need no key or internet. The sheet needs a
   heading row with a product and a quantity column; tax, freight and total rows are skipped. Photos and PDFs are
   sent to Google Gemini by the local API, which needs `AI_API_KEY` in `.env`.
2. **Matching.** An exact SKU or a wording you confirmed before wins. Otherwise the words, size and case pack are
   compared with every product, and rare words count for more. A different size, a word the product does not have or two equally
   good products always asks for your check.
3. **Boxes.** Cases count as boxes. Pieces, kg and litres are divided by the case pack ("64 PCS" of 32 is 2 boxes).
   "Nos", "tin", "bag" or no unit on case goods asks, because it can mean either.
4. **New products** get an AI size estimate, or you type the size. An estimate you accept unchanged stays marked
   *estimated size*; the size and the weight are tracked apart, so the mark goes once both were corrected. They stay upright and use the 3-ply crush rule.
5. **Build loading plan** saves new products and confirmed wordings in this browser, so the next bill needs fewer checks.

**Clear** empties the load for a fresh start and can be undone. Saved products and wordings are kept.

**Pick a demo bill** opens six made-up bill pictures (`public/samples/bills/`): a small grocery load, a dairy depot, tall electronics, a light sweet
order, a 134-box wholesale order and a tricky bill full of doubts. They are drawn from `src/bill/demo-bills.json` by `scripts/make-demo-bills.cjs`.
The website shows saved readings of them; the local app reads the picture with Gemini, so there they need the key.
An Excel sample is in `public/samples/`. To use another AI company, write another `AiProvider`
(`server/ai/provider.ts`) and create it in `server/index.ts`.

### Space presets (approximate, to verify)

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

## Testing

1. The validator came first; every packer and replanner output must pass it.
2. Hand-checkable tests with 3 to 4 boxes.
3. Random stress tests: 1,000 random box sets, zero validator failures.
4. Fixed random seeds so plans and benchmarks are reproducible.
5. Inspect plans in 3D for floating or clipping boxes.
