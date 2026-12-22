# A box in the wrong place: implementation plan

**Goal:** Lock a box where the loader really put it, if it is safe, and replan the rest with few changes.
**Spec:** `docs/superpowers/specs/2026-12-22-misplaced-box-design.md`

## Constraints
- Loaded boxes never move. Every result passes the validator after every single box.

## Review focus
1. The box is put exactly where another copy, or another product, was planned.
2. The box shuts in places nearer the cab.
3. Measurements that overlap slightly, are far off, are empty or are negative.
4. A fragile box put where sturdy ones were to go on top.
5. Undo after the replan, then a refresh.

## Tasks (each: failing test, code, passing test, commit)
- [x] **1.** `src/engine/misplaced.ts` `whereItStands(load, id, spot): { placement } | { problem }`.
- [x] **2.** `replanMisplaced(load, placement)`, `replanMisplacedFull(load, placement)`; stress test.
- [x] **3.** `session.ts` `applyMisplaced(session, plan)`.
- [x] **4.** `MisplacedPanel.tsx` with live 3D preview.
- [x] **5.** Second scenario in `npm run bench:replan`; browser run, review, README.
