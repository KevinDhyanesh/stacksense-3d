# Guided loading: implementation plan

**Goal:** Lead a loader through the plan box by box, with confirm, lock, undo and resume.
**Spec:** `docs/superpowers/specs/2026-12-22-guided-loading-design.md`

## Constraints
- mm and kg. The packer and validator do not change. Every prefix of the loading order must pass the validator.

## Review focus
1. Refresh in the middle of loading: same plan, same step.
2. Damaged saved session, or one with a product or vehicle that no longer exists: ignored, app starts.
3. Boxes that did not fit: said before and after loading, never silently left out.
4. The last box is highlighted like every other.
5. A double click on "Placed" must not confirm two boxes unseen.

## Tasks (each: failing test, code, passing test, commit)
- [x] **1.** `src/engine/sequence.ts` `loadingSequence(placements, catalog, space): { order: string[]; liftOver: string[] }`; stress test.
- [x] **2.** `src/loading/describe.ts` `describeStep(session, catalog, id): StepText`.
- [x] **3.** `src/loading/session.ts` `startSession`, `confirmBox`, `undoLast`, `nextBox`, `loadSession`, `saveSession`.
- [x] **4.** `src/ui/LoadingGuide.tsx`, `LoadScene` `highlightId`, locking in `App.tsx`.
- [x] **5.** Browser run, code review, README.
