# Replanning: A against C

**Question.** When something goes wrong halfway through loading, does following the support dependencies (C) change
fewer planned boxes than planning everything not yet loaded again (A)?

**Answer, for the two cases tested.** Yes.

| Average boxes that change place | A: full | C: dependency-aware |
|---|---|---|
| One box is missing | 5.78 | 0.06 |
| One box is put in the wrong place | 9.16 | 3.73 |

The price: with a missing box, C leaves out very slightly more boxes than A in total. With a misplaced box it leaves
out slightly fewer, but tries more positions than A and takes longer (a few milliseconds).

## How C works
1. Copies of a product are interchangeable, so C first picks the planned place whose loss disturbs least.
2. It follows the "rests on" links up from there and takes off what no longer has 70% support. For a misplaced box it also
   takes off what the box collides with or shuts in. If the rest overloads a box, what stands on that box comes off too.
3. It finds new places for those boxes, with all others where they were.
4. If one of them finds no place, it also plans the last 25% of the other boxes again, then 50%, then 75%. The last resort is A.
   The results below say how often each step was needed.

It stops as soon as every box that had a place has one again. A box that never had room may stay out even if changing
more boxes would fit it. The app tells the loader when that is so.

## How it was measured
- 500 loads for each case, of up to 9 products from the catalog and at least 15 boxes, in a Tata Ace, a Bada Dost class vehicle or a 14 ft truck.
- Loading stops at a random step. Either the box due next is missing, or it is put in a random place at least 10 cm from the plan where it is safe.
  Loads where 40 random tries found no such place were skipped, which favours loads with free space.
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
| Time (ms) | 1.47 | 1.21 |
| Cases where nothing changes (%) | 26 | 95 |
| Rule errors, all cases | 0 | 0 |

C left out fewer boxes than A in 12 cases and more in 14.
C changed fewer boxes in 364, the same in 136, more in 0.
C planned again only the affected boxes in 500 cases, also the last 25% of the others in 0, 50% in 0, 75% in 0, and fell back to A in 0.

Control: with nothing missing, A changes 0.24 boxes on average.

**Something rested on the missing box** (88 cases, on average 16.8 boxes still to load)

| Per case, on average | A: full | C: dependency-aware |
|---|---|---|
| Boxes that change place | 7.31 | 0.32 |
| Boxes that lose their place | 0.170 | 0.034 |
| Boxes left out, with those that never had room | 3.352 | 3.364 |
| Space used (%) | 42.13 | 41.89 |
| Positions tried | 1644 | 527 |
| Time (ms) | 2.16 | 1.76 |
| Cases where nothing changes (%) | 23 | 73 |
| Rule errors, all cases | 0 | 0 |

C left out fewer boxes than A in 6 cases and more in 4.
C changed fewer boxes in 63, the same in 25, more in 0.
C planned again only the affected boxes in 88 cases, also the last 25% of the others in 0, 50% in 0, 75% in 0, and fell back to A in 0.

**Something had to move or lost its place even with C** (24 cases, on average 15.8 boxes still to load)

| Per case, on average | A: full | C: dependency-aware |
|---|---|---|
| Boxes that change place | 8.00 | 1.17 |
| Boxes that lose their place | 0.417 | 0.125 |
| Boxes left out, with those that never had room | 4.792 | 4.667 |
| Space used (%) | 43.87 | 43.87 |
| Positions tried | 1992 | 1071 |
| Time (ms) | 2.40 | 2.23 |
| Cases where nothing changes (%) | 0 | 0 |
| Rule errors, all cases | 0 | 0 |

C left out fewer boxes than A in 3 cases and more in 1.
C changed fewer boxes in 20, the same in 4, more in 0.
C planned again only the affected boxes in 24 cases, also the last 25% of the others in 0, 50% in 0, 75% in 0, and fell back to A in 0.

### One box is put in the wrong place

**All cases** (500 cases, on average 14.4 boxes still to load)

| Per case, on average | A: full | C: dependency-aware |
|---|---|---|
| Boxes that change place | 9.16 | 3.73 |
| Boxes that lose their place | 0.334 | 0.250 |
| Boxes left out, with those that never had room | 2.100 | 2.016 |
| Space used (%) | 25.54 | 25.52 |
| Positions tried | 1131 | 1639 |
| Time (ms) | 1.48 | 2.57 |
| Cases where nothing changes (%) | 13 | 39 |
| Rule errors, all cases | 0 | 0 |

C left out fewer boxes than A in 22 cases and more in 4.
C changed fewer boxes in 382, the same in 118, more in 0.
C planned again only the affected boxes in 448 cases, also the last 25% of the others in 17, 50% in 15, 75% in 8, and fell back to A in 12.

23 more loads were skipped because 40 random tries found no safe wrong place.

**Something had to move or lost its place even with C** (305 cases, on average 17.6 boxes still to load)

| Per case, on average | A: full | C: dependency-aware |
|---|---|---|
| Boxes that change place | 12.78 | 6.11 |
| Boxes that lose their place | 0.538 | 0.410 |
| Boxes left out, with those that never had room | 2.370 | 2.236 |
| Space used (%) | 26.12 | 26.07 |
| Positions tried | 1383 | 2550 |
| Time (ms) | 1.66 | 3.38 |
| Cases where nothing changes (%) | 0 | 0 |
| Rule errors, all cases | 0 | 0 |

C left out fewer boxes than A in 21 cases and more in 2.
C changed fewer boxes in 250, the same in 55, more in 0.
C planned again only the affected boxes in 253 cases, also the last 25% of the others in 17, 50% in 15, 75% in 8, and fell back to A in 12.

## What this does not show
- Only one missing or one misplaced box per case was tested. Wrong sizes and a smaller vehicle are not built yet.
- C is not certain to change fewer boxes on every load, as the misplaced results show. In 4,500 more random
  part-loads with one or more boxes missing, it changed more than A in 10.
- A random wrong place is harsher than a real mistake, which is often close to the plan or a mix-up of two places.
- Much of C's gain with missing boxes is that identical boxes can stand in for each other, so the gap can go where nothing
  rests on it. The third table leaves those easy cases out; it has few cases.
- Approach B (continuity-aware) was not built, so nothing here says whether C beats B.
- These are generated loads, not recorded ones, and the standard Bischoff and Ratcliff sets were not used.
