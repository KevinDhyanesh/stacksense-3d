# StackSense 3D product catalog (v2, 21 Dec 2026)

118 SKUs of real Indian goods, in the engine's `ItemType` format (mm, kg). Every row says where each number came from.

Files:
- `stacksense-catalog.json` is an `ItemType[]` the packer can use directly. Each item also carries a `meta` block (brand, category, case pack, field status, source URL), which the engine ignores. Items whose size or weight is an estimate have `estimated: true`, so the review table flags them.
- `stacksense-catalog.csv` has the same rows for Excel, plus the notes and rules behind every value.
- `build.py` regenerates both files.

## Coverage

| Group | SKUs | Size | Weight | Source |
|---|---|---|---|---|
| Appliances (fridges incl. 653 L side-by-side, front/top/semi-auto washers, microwaves, TVs 32" to 65", monitors, split AC 1 to 2 ton indoor + outdoor) | 40 | official packing size | official packing weight | Samsung India product spec pages |
| Dairy and food shippers (ghee tins, pouches and jars, butter, milk powder, UHT and flavoured milk, curd, lassi, paneer, khoa, sweets, biscuits, turmeric) | 65 | carton size from a published tender | derived from contents + packaging | tenders from Sanchi Indore and Jabalpur, OMFED (2018, 2025, 2026), Jharkhand Milk Federation, Milma, Ponlait, Aavin Krishnagiri and Salem, CG Dairy Federation, MRCMPU |
| Glass milk and ghee jars | 4 | 2 from tender, 2 estimated from Milma's stated jar layout | derived | Sanchi, Milma |
| Staples and beverages (50 kg grain bag, 15 L oil tin, 1 L x 12 water) | 3 | 1 derived from IS 12650, 2 estimated | derived | IS 12650, tin supplier listing, bisleri.com |
| General cartons (stationery, light and bulky goods) | 6 | real carton sizes (SecureShip file, UPSC tender) | estimated for SecureShip, derived for UPSC | uploaded SecureShip CSV, UPSC carton tender |

What is sourced: the size of 113 of the 118 SKUs (96%) comes straight from a manufacturer or tender document; 1 more is derived from a standard and 4 are estimates. Weight is official for 40 SKUs, derived by arithmetic for 74, and estimated for 4. Fragility, orientation and crush limit are rule-based estimates for every row; the rules are below.

Mix: 22 SKUs over 25 kg, 32 fragile SKUs (TVs, monitors, microwaves, glass, cups, biscuits, soft sweets), and 17 SKUs at 5 kg or less.

## Rules used

- **Derived weight** = net contents + primary packs + carton. Densities: ghee 0.91 kg/L, milk 1.03, lassi 1.04, badam milk 1.05. Carton mass = board area x 0.55 kg/m2 (3-ply) or 0.95 kg/m2 (5-ply), unless the tender states the box mass.
- **Crush limit, corrugated cartons** = McKee box compression (ECT 3.5 kN/m and 3 mm board for 3-ply; 6.5 kN/m and 6 mm for 5-ply) divided by a safety factor of 4 for humidity and road vibration. One tender (Salem) states a box compression of 300 kg, which gives 75 kg.
- **Crush limit, appliances** = (stack limit - 1) x own weight: fridges and front-load washer stack 2, semi-auto washers and AC outdoor units 3, microwaves and AC indoor units 4, monitors 3 (49-inch 2), side-by-side fridge 1. TVs ship on edge, so nothing goes on top (0 kg).
- **Bags and tins**: 50 kg grain bags stack 20 high (crush 950 kg). 15 L tins stack 5 high (crush 58 kg).
- **Orientation**: liquids, jars, tins, cups, appliances and biscuits stay upright (`LWH`, `WLH`). Solid blocks, powders and general cartons may turn any way.
- **Fragile**: glass, screens, microwave doors, thin PP cups, biscuits and soft sweets.

## Caveats

- Tender documents are what each dairy asked its box supplier to make (2015 to 2025). They are real shipper sizes, but brands change cartons over time. Some list inner size only; where both are given the outer size is used.
- The 15 L oil tin size is an estimate because the IS 10325 text could not be retrieved; its weight uses a real empty-tin mass (930 g).
- The Bisleri case size is an estimate: bisleri.com confirms the 12-bottle case but publishes no carton size.
- Two Milma glass-jar cartons (ghee 500 ml x 9, 1 L x 6) have estimated sizes: the tender gives the jar count and layout but no carton size.
- The Ponlait rows and OMFED 2018 items from 06 onward were read from summaries of the tender PDFs; spot-check them against the PDFs before the viva.
- Still no public carton sizes for detergent, soap, edible-oil pouches or soft drinks. Those brands don't publish them and there are no co-op tenders for them.
- A packing check with the Day 2 engine placed every box with no validator errors in a Tata Ace, a Bada Dost, a 14 ft truck and a 19 ft truck (side-by-side fridges, AC units, ghee jars, turmeric).

## Sources

- Samsung India spec pages, one per appliance (URL in each row).
- Indore Sahakari Dugdh Sangh (Sanchi) tender ISDSM/PUR/2024/051: https://www.sanchiindore.com/CMS/PageImgDoc/eda8dcd2-f756-4af6-86fd-85d6028e97cd-Tenderdocuments.pdf
- OMFED C.B. box tender MM/94 (closing 09.01.2026): https://omfed.com/wp-content/uploads/2025/12/e-tender-of-C.B.Box_.pdf
- OMFED packing materials tender MM/113 (2025): https://omfed.com/wp-content/uploads/2025/10/packing-materials200925.pdf
- Jharkhand Milk Federation corrugated box tender (2020): https://jmf.coop/pdf/Tender%20for%20Corrugated%20Box%20(CBX).pdf
- Krishnagiri DCMPU re-tender (2019): http://5.imimg.com/data5/QH/KV/CU/TDR-1775/td-kgi166420-retender.pdf
- Salem DCMPU tender (2015): http://3.imimg.com/data3/KR/WK/HTT-1396/1396_2015-02-13-22-13-20_1423845800.pdf
- CG Dairy Federation packing tender (2019): https://cgcoopdairyfed.in/wp-content/uploads/2024/04/Tender-form-for-Packing-Materials-IInd.pdf
- IS 12650:2003, jute bags for 50 kg foodgrains: https://archive.org/download/gov.in.is.12650.2003/is.12650.2003.pdf
- 15 kg tin (930 g): https://www.tradeindia.com/products/15-l-tin-container-9490943.html
- Bisleri 1 L case: https://www.bisleri.com/bisleri-water-bottles/BISW-1LTR12-240.html
- Milma butter carton tender (2025): https://milma.com/storage/tendernotices/March2025/RYiTTdYTVnGlRnrk9kSD.pdf
- Milma glass jar tender (2025): https://milma.com/storage/tendernotices/August2025/MLrFyGiL6u85QUEHjAQy.pdf
- Ponlait packing tender (2023): https://www.py.gov.in/sites/default/files/ponlait30122023.pdf
- OMFED packing materials tender (28.04.2026): https://omfed.com/wp-content/uploads/2026/05/Tender-packing-materials-28.04.2026.pdf
- OMFED packing tender (2018): https://www.omfed.com/tenders2018/Tender%20FOR%20PACKING221218.pdf
- Jabalpur Sahakari Dugdh Sangh ghee liner and corrugated box tender (2021): https://www.sanchijabalpur.com/CMS/PageImgDoc/7390ac0b-6af3-4e12-a4f9-2b5c0920f288-Aug21%20opening%20JSDS%20Packing%202021%20ghee%20liner%20&%20corrugate%20box.pdf
- MRCMPU packing spec: https://mrcmpu.com/uploads/1770791935_d67337f8c1ece251aeb7.pdf
- UPSC cardboard box tender: https://upsc.gov.in/sites/default/files/NIT_Cardboard_Boxes_Final_Uploaded.pdf
