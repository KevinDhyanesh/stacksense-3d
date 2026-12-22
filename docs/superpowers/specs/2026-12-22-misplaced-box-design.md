# A box in the wrong place (batch 7): design

**Why.** The brief calls this the most realistic disruption. Moving a heavy box back costs effort, so when the place
is safe the plan should adapt to the loader, not the other way round.

**Goals**
- The loader says where the box really is: distance from the front and from a side wall, on the floor or on other boxes, and how it is turned. The 3D view shows it there at once.
- A place that is impossible or unsafe is refused with the reason, and the plan stays as it was.
- Otherwise the box is locked where it is and the rest is replanned with as few changes as possible.

**Non-goals.** Placing by tapping in 3D, a wrong size, a smaller vehicle, approach B. For an earlier box, use Undo first.

## Approaches
| Approach | Trade-off |
|---|---|
| Ask the loader to move it back | No planning, but re-handles a box that may be fine |
| A: lock it, plan every other box again | Simple, changes the most |
| **C: lock it, re-place only what collides with it, is shut in behind it or lost its support (chosen)** | Reuses the Day 6 links |

## Rules
1. The loader measures by hand, so overlaps of up to 3 cm with a wall, a loaded box or a box still to come are closed up to touching.
2. The height is worked out from what the box stands on.
3. "Safe" means the loaded boxes pass the validator with the box where it is.
4. Copies are interchangeable: another copy may take the planned place that is now empty, if that changes fewer boxes.
5. Afterwards the rules of the missing-box replanning apply: whole-plan check, fall back to A, retry boxes that had no room.
6. When a box loses its place, C first widens the region from the end of the loading order (25%, 50%, 75%) before it falls back to A.
