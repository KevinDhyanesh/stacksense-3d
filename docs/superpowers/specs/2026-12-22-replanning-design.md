# Replanning when a box is missing (Day 6): design

**Why.** The project's research claim is plan continuity: when something goes wrong halfway, the loader should
re-handle as few boxes as possible. The first case is a box on the bill that is not there.

**Goals**
- Boxes already confirmed never move.
- The loader sees what would change before accepting it.
- Dependency-aware replanning (C) is compared with full replanning (A) on the same cases, honestly.

**Non-goals.** Misplaced boxes, wrong sizes, a different vehicle, approach B, and putting a found box back in.

## Approaches
| Approach | Trade-off |
|---|---|
| A: keep confirmed boxes, plan all the others again | Simple, but moves boxes that had no problem |
| **C: follow the "rests on" links from the missing box, re-place only what lost its support, check the whole plan, fall back to A (chosen)** | More code, fewest changes |

## Rules
1. Copies of a product are interchangeable, so C leaves out the copy whose place matters least. One that had no room anyway goes first.
2. A box that lost a support but still has 70% stays.
3. If the weight then falls wrongly, what stands on the overloaded box is re-placed. If a box loses its place, more boxes are planned again from the end of the loading order (25%, 50%, 75%), then all of them (A).
4. A new place must be reachable from the door past the confirmed boxes.
5. Boxes that had no room get another try in the space that came free.

**Measure.** A box counts as changed when no box of its product was planned within 5 cm of its place, standing the
same way. This ignores swaps between identical boxes and tiny shifts, which would flatter C.
