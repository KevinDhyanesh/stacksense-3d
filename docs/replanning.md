# Replanning after a missing box: A against C

**Question.** When a box turns out to be missing halfway through loading, does following the support
dependencies (C) change fewer planned boxes than planning everything not yet loaded again (A)?

**Answer, for this case.** Yes. C changed fewer boxes than A in most cases and never more in these 500, with nearly the same
space used. The price is small: by moving less, C sometimes misses a chance to fit a box that had no room before, so
it leaves out slightly more boxes in total and uses slightly less space.

## How it was measured
- 500 loads of 4 to 9 products from the catalog, at least 15 boxes, in a Tata Ace, a Bada Dost class vehicle or a 14 ft truck.
- Loading stops at a random step, and the box due next is missing. Both approaches get the same case, the same rules and the same loaded boxes.
- A box counts as changed when no box of its product was planned within 5 cm of its place, standing the same way.
- A starts from the corner of the old plan, not of the vehicle. The old plan had been centred, and without this A would
  move boxes for that reason alone. The control below shows how little of A's result is still noise.
- Seeded, so `npm run bench:replan` gives the same counts every time. Times depend on the computer.

## Results

**All cases** (500 cases, on average 14.0 boxes still to load)

| Per case, on average | A: full | C: dependency-aware |
|---|---|---|
| Boxes that change place | 5.78 | 0.06 |
| Boxes that lose their place | 0.046 | 0.006 |
| Boxes left out, with those that never had room | 1.946 | 1.952 |
| Space used (%) | 25.06 | 24.98 |
| Positions tried | 930 | 259 |
| Time (ms) | 1.13 | 0.84 |
| Cases where nothing changes (%) | 26 | 95 |
| Rule errors, all cases | 0 | 0 |

C left out fewer boxes than A in 12 cases and more in 14.
C changed fewer boxes in 364, the same in 136, more in 0. C fell back to A in 0.

Control: with nothing missing, A changes 0.24 boxes on average.

**Something rested on the missing box** (88 cases, on average 16.8 boxes still to load)

| Per case, on average | A: full | C: dependency-aware |
|---|---|---|
| Boxes that change place | 7.31 | 0.32 |
| Boxes that lose their place | 0.170 | 0.034 |
| Boxes left out, with those that never had room | 3.352 | 3.364 |
| Space used (%) | 42.13 | 41.89 |
| Positions tried | 1644 | 463 |
| Time (ms) | 1.64 | 1.17 |
| Cases where nothing changes (%) | 23 | 73 |
| Rule errors, all cases | 0 | 0 |

C left out fewer boxes than A in 6 cases and more in 4.
C changed fewer boxes in 63, the same in 25, more in 0. C fell back to A in 0.

**Something had to move or lost its place even with C** (24 cases, on average 15.8 boxes still to load)

| Per case, on average | A: full | C: dependency-aware |
|---|---|---|
| Boxes that change place | 8.00 | 1.17 |
| Boxes that lose their place | 0.417 | 0.125 |
| Boxes left out, with those that never had room | 4.792 | 4.667 |
| Space used (%) | 43.87 | 43.87 |
| Positions tried | 1992 | 834 |
| Time (ms) | 1.92 | 1.55 |
| Cases where nothing changes (%) | 0 | 0 |
| Rule errors, all cases | 0 | 0 |

C left out fewer boxes than A in 3 cases and more in 1.
C changed fewer boxes in 20, the same in 4, more in 0. C fell back to A in 0.

## What this does not show
- Only one missing box per case was tested. Misplaced boxes, wrong sizes and a smaller vehicle are not built yet.
- C is not certain to change fewer boxes on every load. On random, very tight loads made to break it, it changed more than
  A in about 1 of 190 replans.
- Much of C's gain is that identical boxes can stand in for each other, so the gap can go where nothing rests on it.
  The last table leaves those easy cases out; it has few cases.
- Approach B (continuity-aware) was not built, so nothing here says whether C beats B.
- These are generated loads, not recorded ones, and the standard Bischoff and Ratcliff sets were not used.
- Time does not matter here: both take a millisecond or two.
