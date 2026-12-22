# Bill to items (Day 4): design

**Why.** Today the load is a fixed sample. The point of StackSense is that a dispatch bill becomes a
loading plan, so this day connects a real bill to the packer.

**Goals**
- Upload a bill as Excel/CSV, photo or PDF and get a table the loader can correct.
- Match each line to the 118-SKU catalog and turn the billed quantity into a number of boxes.
- Items the catalog does not know get an AI size estimate, clearly flagged. What the loader corrects
  is saved, so the catalog grows with use.
- Excel must work with no AI key and no internet.

**Non-goals.** Several delivery stops, prices and tax, old binary `.xls`, accounts or a server database.

**Never.** An estimated or doubtful line must not reach the packer looking like a confirmed one.

## Approaches
| Approach | Trade-off |
|---|---|
| AI reads everything, including the matching | Least code, but Excel would need a key, and nobody can explain or test why a line matched |
| **Parse Excel in the browser, AI only for photos/PDF and unknown sizes, matching in our own code (chosen)** | More code, but offline for Excel, testable, explainable in the review |
| OCR on the laptop (Tesseract) | No key at all, but poor on phone photos and tables |

The AI provider sits behind one interface (`server/ai/provider.ts`). Gemini is the assumed default because
its Flash models have a free tier; KEV has not confirmed the provider.

## How it behaves
1. **Read.** Excel/CSV: find the header row by its column names, skip tax, freight and total rows.
   Photo/PDF: the local API sends the file to the AI, which returns lines in a fixed JSON shape.
2. **Match.** Exact SKU, a wording the loader matched before, or word-and-size similarity. Each line is
   `matched`, `check` (doubtful) or `new` (nothing close). A brand or word the catalog has never seen can
   never be better than `check`.
3. **Count boxes.** Cases count as boxes. Pieces, kg and litres are divided by the case pack and rounded
   up. A unit that could mean either ("Nos") or cannot be converted is marked `check`.
4. **Review.** Loader fixes product, boxes and sizes. Every `check` or `new` line needs a decision before
   the plan can be built. Lines can be removed.
5. **Save.** Building the plan stores corrected items and wording-to-product choices in `localStorage`.

New items stay upright, and their crush limit uses the catalog's box-compression rule for the weaker 3-ply board.
