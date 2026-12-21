# StackSense 3D product catalog (v1, 21 Dec 2026)

48 SKUs of real Indian goods, in the engine's `ItemType` format (mm, kg). Every row says where each number came from.

Files:
- `stacksense-catalog.json` is an `ItemType[]` the packer can use directly. Each item also carries a `meta` block (brand, category, case pack, field status, source URL), which the engine ignores. Items whose size or weight is an estimate have `estimated: true`, so the review table flags them.
- `stacksense-catalog.csv` has the same rows for Excel, plus the notes and rules behind every value.
- `build.py` regenerates both files.

## Coverage

| Group | SKUs | Size | Weight | Source |
|---|---|---|---|---|
| Appliances (fridges, washing machines, microwaves, TVs, split AC) | 13 | official packing size | official packing weight | Samsung India product spec pages |
| Dairy and food shippers (ghee, butter, milk powder, UHT milk, glass bottles, curd, lassi, paneer, biscuits, sweets) | 28 | carton size from a published tender | derived from contents + packaging | tenders from Sanchi Indore, OMFED, Jharkhand Milk Federation, Aavin Krishnagiri and Salem, CG Dairy Federation |
| Staples and beverages (50 kg grain bag, 15 L oil tin, 1 L x 12 water) | 3 | 1 derived from IS 12650, 2 estimated | derived | IS 12650, tin supplier listing, bisleri.com |
| General cartons (light and bulky goods) | 4 | real SecureShip 5-ply carton sizes | estimated | uploaded SecureShip CSV |

What is sourced: the size of 45 of the 48 SKUs (94%) comes straight from a manufacturer or tender document. Weight is official for 13 SKUs, derived by arithmetic for 31 SKUs, and estimated for 4. Fragility, orientation and crush limit are rule-based estimates for every row; the rules are below.

Mix: 9 SKUs over 25 kg (grain bag, washing machines, fridges, white butter, AC outdoor unit), 12 fragile SKUs (TVs, microwaves, glass bottles, cups, biscuits, peda), and 5 SKUs at 5 kg or less.

## Rules used

- **Derived weight** = net contents + primary packs + carton. Densities: ghee 0.91 kg/L, milk 1.03, lassi 1.04. Carton mass = board area x 0.55 kg/m2 (3-ply) or 0.95 kg/m2 (5-ply), unless the tender states the box mass.
- **Crush limit, corrugated cartons** = McKee box compression (ECT 3.5 kN/m and 3 mm board for 3-ply; 6.5 kN/m and 6 mm for 5-ply) divided by a safety factor of 4 for humidity and road vibration. One tender (Salem) states a box compression of 300 kg, which gives 75 kg.
- **Crush limit, appliances** = (stack limit - 1) x own weight: fridges and front-load washer stack 2, semi-auto washers and AC outdoor units 3, microwaves and AC indoor units 4. TVs ship on edge, so nothing goes on top (0 kg).
- **Bags and tins**: 50 kg grain bags stack 20 high (crush 950 kg). 15 L tins stack 5 high (crush 58 kg).
- **Orientation**: liquids, jars, tins, cups, appliances and biscuits stay upright (`LWH`, `WLH`). Solid blocks, powders and general cartons may turn any way.
- **Fragile**: glass, screens, microwave doors, thin PP cups, biscuits and soft sweets.

## Caveats

- Tender documents are what each dairy asked its box supplier to make (2015 to 2025). They are real shipper sizes, but brands change cartons over time. Some list inner size only; where both are given the outer size is used.
- The 15 L oil tin size is an estimate because the IS 10325 text could not be retrieved; its weight uses a real empty-tin mass (930 g).
- The Bisleri case size is an estimate: bisleri.com confirms the 12-bottle case but publishes no carton size.
- A packing check with the Day 2 engine placed every box with no validator errors in a Tata Ace, a Bada Dost and a 14 ft truck.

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
