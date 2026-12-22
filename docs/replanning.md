# Replanning: A against C

**Question.** When something goes wrong halfway through loading, does following the support dependencies (C) change
fewer planned boxes than planning everything not yet loaded again (A)?

**Answer, for the two cases tested.** Yes.

| Average boxes that change place | A: full | C: dependency-aware |
|---|---|---|
| One box is missing | 5.78 | 0.06 |
| One box is put in the wrong place | 9.22 | 3.90 |

The price: with a missing box, C leaves out very slightly more boxes than A in total. With a misplaced box it leaves
out slightly fewer, but tries more positions than A and takes longer (a few milliseconds).

## How it was measured
- 500 loads for each case, of 4 to 9 products from the catalog and at least 15 boxes, in a Tata Ace, a Bada Dost class vehicle or a 14 ft truck.
- Loading stops at a random step. Either the box due next is missing, or it is put in a random place at least 10 cm from the plan where it is safe.
  Both approaches get the same case, the same rules and the same loaded boxes.
- A box counts as changed when no box of its product was planned within 5 cm of its place, standing the same way. The misplaced box itself is not counted.
- A starts from the corner of the old plan, not of the vehicle. The old plan had been centred, and without this A would
  move boxes for that reason alone. The control below shows how little of A's result is still noise.
- Seeded, so `npm run bench:replan` gives the same counts every time. Times depend on the computer.

## Results

### One box is missing

**All cases** (500 cases, on average 14.0 boxes still to load)

| Per case, on average | A: full | C: dependency-aware |
|---|---|---|
| Boxes that change place | 5.78 | 0.06 |
| Boxes that lose their place | 0.046 | 0.006 |
| Boxes left out, with those that never had room | 1.946 | 1.952 |
| Space used (%) | 25.06 | 24.98 |
| Positions tried | 930 | 271 |
| Time (ms) | 1.36 | 1.00 |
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
| Positions tried | 1644 | 527 |
| Time (ms) | 1.96 | 1.49 |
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
| Positions tried | 1992 | 1071 |
| Time (ms) | 2.14 | 2.09 |
| Cases where nothing changes (%) | 0 | 0 |
| Rule errors, all cases | 0 | 0 |

C left out fewer boxes than A in 3 cases and more in 1.
C changed fewer boxes in 20, the same in 4, more in 0. C fell back to A in 0.

### One box is put in the wrong place

**All cases** (500 cases, on average 14.3 boxes still to load)

| Per case, on average | A: full | C: dependency-aware |
|---|---|---|
| Boxes that change place | 9.22 | 3.90 |
| Boxes that lose their place | 0.350 | 0.272 |
| Boxes left out, with those that never had room | 2.114 | 2.042 |
| Space used (%) | 25.75 | 25.68 |
| Positions tried | 1141 | 1736 |
| Time (ms) | 1.35 | 2.20 |
| Cases where nothing changes (%) | 12 | 37 |
| Rule errors, all cases | 0 | 0 |

C left out fewer boxes than A in 22 cases and more in 5.
C changed fewer boxes in 378, the same in 120, more in 2. C fell back to A in 15.

**Something had to move or lost its place even with C** (313 cases, on average 17.4 boxes still to load)

| Per case, on average | A: full | C: dependency-aware |
|---|---|---|
| Boxes that change place | 12.62 | 6.24 |
| Boxes that lose their place | 0.550 | 0.435 |
| Boxes left out, with those that never had room | 2.326 | 2.217 |
| Space used (%) | 26.19 | 26.06 |
| Positions tried | 1379 | 2639 |
| Time (ms) | 1.49 | 2.92 |
| Cases where nothing changes (%) | 0 | 0 |
| Rule errors, all cases | 0 | 0 |

C left out fewer boxes than A in 21 cases and more in 4.
C changed fewer boxes in 251, the same in 60, more in 2. C fell back to A in 15.

## What this does not show
- Only one missing or one misplaced box per case was tested. Wrong sizes and a smaller vehicle are not built yet.
- C is not certain to change fewer boxes on every load, as the misplaced results show. On random, very tight loads made to
  break it, an earlier version changed more than A in about 1 of 190 missing-box replans.
- A random wrong place is harsher than a real mistake, which is often close to the plan or a mix-up of two places.
- Much of C's gain with missing boxes is that identical boxes can stand in for each other, so the gap can go where nothing
  rests on it. The third table leaves those easy cases out; it has few cases.
- Approach B (continuity-aware) was not built, so nothing here says whether C beats B.
- These are generated loads, not recorded ones, and the standard Bischoff and Ratcliff sets were not used.
