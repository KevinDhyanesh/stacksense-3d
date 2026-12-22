# Bill to items: implementation plan

**Goal:** Upload a bill, review the matched items, build the 3D plan from them.
**Spec:** `docs/superpowers/specs/2026-12-22-bill-to-items-design.md`
**Tech:** existing stack plus `read-excel-file` (browser) and `@google/genai` (server only).

## Constraints
- mm and kg everywhere. The AI key stays in the server; the server listens on this machine only.
- Existing engine files do not change behaviour. `pack` ids are per SKU, so lines with the same SKU are merged first.

## Review focus
1. The same product on two bill lines: quantities are added, no duplicate box ids.
2. Title rows above the header and total/tax rows below: skipped.
3. AI returns malformed JSON or impossible sizes: a clear error or a dropped estimate, never a bad box.
4. Corrupt or full `localStorage`: the app still starts and still builds the plan.
5. "96 pcs" of a 16-pack is 6 boxes, not 96.

## Tasks (each: failing test, code, passing test, commit)
- [x] **1. Read rows.** `src/bill/types.ts` `BillLine { description, quantity, unit?, code? }`;
      `src/bill/rows.ts` `rowsToBillLines(rows): BillLine[]`, `parseCsv(text): string[][]`; `src/bill/readFile.ts`.
- [x] **2. Match.** `src/bill/match.ts` `createMatcher(catalog, aliases)` returning `(line) => Match { item, status, score }`;
      `src/bill/boxes.ts` `boxesFor(line, item): { boxes, sure, note }`.
- [x] **3. Store.** `src/bill/store.ts` `loadStore`, `saveStore`, `newItem`, `crushLimitFor`, `aliasKey`.
- [x] **4. Review model.** `src/bill/review.ts` `buildRows`, `applyEstimates`, `rowProblem`, `finishReview`.
- [x] **5. Server.** `server/ai/{provider,parse,gemini}.ts`, `server/app.ts` `createApp(provider)`:
      `POST /api/extract` (raw file body), `POST /api/estimate` (`{ descriptions }`).
- [x] **6. Screen.** `src/ui/BillReview.tsx`, upload button in `App.tsx`, sample bills in `public/samples/`.
- [x] **7. Verify.** Tests, lint, build, browser run of the full flow, code review, README.
