# label-geometry

[![tests](https://img.shields.io/badge/tests-53%2F53%20passing-brightgreen)](#tests)
[![dependencies](https://img.shields.io/badge/dependencies-0-blue)](#)
[![license](https://img.shields.io/badge/license-MIT-blue)](./LICENSE)

**Zero-dependency geometry and check-digit helpers for shipping label sheets.**

Stop re-deriving label grids by hand. This package gives you correct, tested math for
the annoying parts of building a label tool: 4×6 thermal crop boxes, Avery sheet
imposition, GTIN check digits, natural SKU ordering and CSV parsing — all in plain
ES modules with no build step and no dependencies.

Built while building [**SellerLabels**](https://sellerlabels.com) — free browser tools for
4×6 thermal label cropping, Amazon FNSKU barcode sheets and bulk barcode generation.

---

## Install

```bash
npm install label-geometry
```

Or drop `index.js` into your project — it is a single file with ESM `export`s, no bundler required.

```js
import {
  AVERY_5160,
  sheetLayout,
  toPdfBox,
  fitLabel,
  gtinCheckDigit,
  sortPicklist,
} from 'label-geometry';
```

Requires Node 18+ (or any modern browser). No runtime dependencies.

---

## Why this exists

Every "print labels at home" tool hits the same four problems, and every developer
solves them slightly wrong:

1. **The label grid math** — margins, gutters, col/row indexing. Off by half a
   point and the bottom row drifts off the sheet by the tenth label.
2. **Coordinate systems** — label sheets are laid out top-origin (how humans think),
   PDFs are bottom-origin. Endless sign errors.
3. **Check digits** — UPC-A, EAN-13, GTIN-14 and GTIN-8 all use the same GS1 mod-10
   rule, but with confusing alternating weights.
4. **Sort order** — `SKU-10` should come *after* `SKU-2` in a picklist, not before.

This package handles all four, with assertions that prove it.

---

## Geometry

All geometry values are **PDF points** (1 pt = 1/72 in). Sheet boxes are
**top-origin** — `y` grows downward. Convert with `toPdfBox()` before drawing.

### Sheet templates

```js
import { AVERY_5160, A4_4UP, sheetLayout } from 'label-geometry';

sheetLayout(AVERY_5160); // 30 boxes, 3 cols x 10 rows, US Letter
sheetLayout(A4_4UP);     //  4 boxes, 105 x 148.5 mm blocks, A4
```

`AVERY_5160` is US Letter 8.5 × 11 in, 30 labels of 2.625 × 1 in, 0.5 in top margin,
0.1875 in left margin, 0.125 in horizontal gutter, no vertical gutter:

```
0.1875*2 + 2.625*3 + 0.125*2 = 8.5 in   ← exact, no rounding drift
0.5*2    + 1.0*10            = 11 in    ← exact
```

### Custom sheets

```js
import { sheetLayout, inToPt, mmToPt } from 'label-geometry';

const boxes = sheetLayout({
  pageWidth: inToPt(8.5),
  pageHeight: inToPt(11),
  cols: 2,
  rows: 5,
  labelWidth: inToPt(4),
  labelHeight: inToPt(2),
  marginTop: inToPt(0.5),
  marginLeft: inToPt(0.15625),
  gapX: inToPt(0.1875),
  gapY: inToPt(0.125),
});

// boxes[0] -> { index: 0, row: 0, col: 0, x: 11.25, y: 36, width: 288, height: 144 }
```

`sheetLayout()` throws a `RangeError` if the grid does not fit — you find out at
build time instead of on page 3 of a customer's print run.

### Drawing with pdf-lib

```js
import { PDFDocument } from 'pdf-lib';
import { AVERY_5160, sheetLayout, toPdfBox } from 'label-geometry';

const doc = await PDFDocument.create();
const page = doc.addPage([AVERY_5160.pageWidth, AVERY_5160.pageHeight]);

for (const box of sheetLayout(AVERY_5160).slice(0, 30)) {
  const r = toPdfBox(box, AVERY_5160.pageHeight);
  page.drawRectangle({ ...r, borderWidth: 0.5 });
}

await doc.save();
```

### 4×6 thermal crop

`fitLabel()` returns the box where a source page should be drawn inside a 4 × 6 in
label, **uniformly scaled** (aspect ratio preserved, never stretched):

```js
import { fitLabel, inToPt, mmToPt } from 'label-geometry';

// A4 invoice -> 4x6 thermal label, centred
const { x, y, width, height, scale } = fitLabel({
  pageWidth: mmToPt(210),
  pageHeight: mmToPt(297),
  labelWidth: inToPt(6),
  labelHeight: inToPt(4),
  anchor: 'center',
  margin: 0,
});
```

Anchors: `center`, `top-left`, `top-right`, `bottom-left`, `bottom-right`.

### Sheets needed

```js
import { sheetsNeeded } from 'label-geometry';

sheetsNeeded(45, 4);  // 12  (45 labels on 4-up A4)
sheetsNeeded(31, 30); //  2  (31 FNSKU labels on Avery 5160)
```

---

## Check digits (GS1 mod-10)

`gtinCheckDigit()` works for **UPC-A (11), EAN-13 (12), GTIN-14 / ITF-14 (13) and
GTIN-8 (7)** — the algorithm is identical, only the length changes.

```js
import { gtinCheckDigit, isValidGtin, withCheckDigit } from 'label-geometry';

gtinCheckDigit('400638133393');  // 1  -> EAN-13 4006381333931
gtinCheckDigit('03600029145');   // 2  -> UPC-A  036000291452
gtinCheckDigit('0001234560001'); // 2  -> GTIN-14 00012345600012

isValidGtin('4006381333931');    // true
isValidGtin('4006381333932');    // false

withCheckDigit('400638133393');  // '4006381333931'
```

Spaces and dashes are ignored, so `gtinCheckDigit('400 638-133 393')` works.

```js
import { isFnskuLike } from 'label-geometry';

isFnskuLike('X001ABCDEF'); // true  — Amazon FNSKU shape
```

> `isFnskuLike()` is a *shape* check only. FNSKU values are issued by Amazon and do
> not carry a GS1 check digit.

---

## Picklists and bulk CSV

```js
import { sortPicklist, groupPicklist, parseCsvObjects } from 'label-geometry';

const rows = parseCsvObjects(`
sku,bin,qty
SKU-10,A2,4
SKU-2,A2,1
SKU-1,B1,7
`);

sortPicklist(rows, 'sku').map((r) => r.sku);
// ['SKU-1', 'SKU-2', 'SKU-10']  <- natural, not lexicographic

groupPicklist(rows, 'bin', 'sku');
// { A2: [SKU-2, SKU-10], B1: [SKU-1] }
```

`parseCsvObjects()` handles quoted fields, escaped quotes (`""`), CRLF and a
leading UTF-8 BOM — everything Excel exports throw at you.

`sortPicklist()` never mutates its input.

---

## API

| Export | Signature | Returns |
|---|---|---|
| `mmToPt` | `(mm)` | points |
| `inToPt` | `(inches)` | points |
| `ptToMm` | `(pt)` | millimetres |
| `ptToIn` | `(pt)` | inches |
| `PAGE_LETTER` | constant | `{ width: 612, height: 792 }` |
| `PAGE_A4` | constant | `{ width: 595.28, height: 841.89 }` |
| `AVERY_5160` | constant | sheet template (30-up) |
| `A4_4UP` | constant | sheet template (4-up) |
| `sheetLayout` | `(template)` | `LabelBox[]` |
| `sheetsNeeded` | `(count, perSheet)` | integer |
| `toPdfBox` | `(box, pageHeight)` | bottom-origin `Box` |
| `fitLabel` | `(opts)` | `{ x, y, width, height, scale }` |
| `snapBox` | `(box, precision?)` | rounded `Box` |
| `gtinCheckDigit` | `(body)` | `0–9` |
| `isValidGtin` | `(gtin)` | boolean |
| `withCheckDigit` | `(body)` | string |
| `isFnskuLike` | `(value)` | boolean |
| `naturalCompare` | `(a, b)` | comparator |
| `sortPicklist` | `(items, key?, dir?)` | new array |
| `groupPicklist` | `(items, key, sortBy?)` | `Record<string, T[]>` |
| `parseCsv` | `(text)` | `string[][]` |
| `parseCsvObjects` | `(text, opts?)` | `Record<string,string>[]` |

TypeScript definitions ship in `index.d.ts`.

---

## Tests

```bash
node test.js
# 53/53 assertions passed — label-geometry OK
```

No test framework — just `node:assert`. Covers grid arithmetic against exact paper
maths, non-overlap of every box, page bounds, check digits against known-valid
GTINs, natural sort stability, non-mutation, and CSV edge cases.

---

## Browser usage

```html
<script type="module">
  import { AVERY_5160, sheetLayout } from './label-geometry/index.js';
  console.log(sheetLayout(AVERY_5160).length); // 30
</script>
```

It is tree-shakeable ESM with `"sideEffects": false`.

---

## Related

Looking for the browser tools instead of the library?

- **[SellerLabels](https://sellerlabels.com)** — free, no-signup labels in your browser:
  Meesho / Flipkart / Amazon Easy Ship 4×6 thermal crop, Amazon FNSKU barcode sheets,
  Avery 5160 multi-SKU sheets and bulk CSV barcodes. Files never leave your device.
- **[SizeKit](https://sizekit.in)** — free image, PDF and photo-signature resizers for
  government exam and job applications.

## License

[MIT](./LICENSE) © Imran Quraishi
