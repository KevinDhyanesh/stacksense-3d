# Guided loading (Day 5): design

**Why.** A 3D picture does not tell a loader what to pick up next. The brief asks for step-by-step
instructions where the worker confirms each box and confirmed boxes stay locked.

**Goals**
- One box at a time: what it is, where it goes, which way it faces, what it stands on.
- "Placed" locks the box and moves on. "Undo" takes back the last one.
- An order a person can really follow: everything a box rests on is already there, and nothing already
  loaded stands between its place and the door.
- Progress survives a refresh or a closed browser.

**Non-goals.** Missing, misplaced or wrong-size boxes (Day 6 replanning), several people loading at once, Tamil or Hindi.

**Never.** The plan must not change under a loader who has started. Bill, quantities and vehicle are locked
until loading is finished or stopped.

## Approaches
| Approach | Trade-off |
|---|---|
| Follow the packer's own order | No new code, but it goes heavy to light, so a box near the door can block one behind it |
| Sort by distance from the cab | Simple, but can ask for a box before the one it stands on |
| **Dependency order: supports first, nothing in the way, then front to door (chosen)** | A little more code; the "rests on" links are also what Day 6 needs |

A pallet has no walls, so only "supports first" applies to it. If two boxes block each other, the guide still
gives a step, and says the box must be lifted over.

The saved session holds the placements themselves, not the bill, so a later change to the packer cannot move
boxes that are already in the truck. A saved session is only restored when it passes the validator.
