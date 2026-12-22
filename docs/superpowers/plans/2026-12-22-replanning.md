# Replanning: implementation plan

**Goal:** Report a missing box while loading and get a valid plan with as few changes as possible.
**Spec:** `docs/superpowers/specs/2026-12-22-replanning-design.md`

## Constraints
- Confirmed boxes keep position and order. Every result passes the validator after every single box.

## Review focus
1. The missing box is the last one, the only one, or the very first.
2. More than one copy is missing, including copies that had no room.
3. Progress saved by Day 5 code (no `missing` field) still opens.
4. Cancel changes nothing.
5. The comparison is fair to A.

## Tasks (each: failing test, code, passing test, commit)
- [x] **1.** `packBoxes(boxes, space, { fixed, loaded })` in `packer.ts`; `loadingSequence(..., loaded)`.
- [x] **2.** `src/engine/replan.ts` `replanMissing(input): Replan`, `replanFull(input): Replan`; stress test.
- [x] **3.** `session.ts` `planWithout(session, space, count)`, `applyMissing(session, sku, count, plan)`.
- [x] **4.** Missing panel in `LoadingGuide.tsx`.
- [x] **5.** `npm run bench:replan` and `docs/replanning.md`; browser run, review, README.
