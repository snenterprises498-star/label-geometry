/**
 * label-geometry test suite — zero dependencies, run with `node test.js`.
 * Exits non-zero on the first failure summary.
 */
import assert from 'node:assert/strict';
import {
  mmToPt,
  inToPt,
  ptToMm,
  PAGE_LETTER,
  PAGE_A4,
  AVERY_5160,
  A4_4UP,
  sheetLayout,
  sheetsNeeded,
  toPdfBox,
  fitLabel,
  snapBox,
  gtinCheckDigit,
  isValidGtin,
  withCheckDigit,
  isFnskuLike,
  naturalCompare,
  sortPicklist,
  groupPicklist,
  parseCsv,
  parseCsvObjects,
} from './index.js';

let passed = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    passed += 1;
  } catch (err) {
    failures.push(`${name} :: ${err.message}`);
  }
}

const near = (actual, expected, tol = 1e-6) =>
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `expected ${expected} +/- ${tol}, got ${actual}`,
  );

/* ---------------- units ---------------- */

test('inToPt converts 1 inch to 72 points', () => assert.equal(inToPt(1), 72));
test('mmToPt converts 25.4mm to 72 points', () => near(mmToPt(25.4), 72));
test('ptToMm round-trips', () => near(ptToMm(mmToPt(63.5)), 63.5));
test('Letter page is 612 x 792 pt', () => {
  assert.equal(PAGE_LETTER.width, 612);
  assert.equal(PAGE_LETTER.height, 792);
});
test('A4 page is 595.28 x 841.89 pt', () => {
  near(PAGE_A4.width, 595.2756, 1e-3);
  near(PAGE_A4.height, 841.8898, 1e-3);
});

/* ---------------- Avery 5160 ---------------- */

test('Avery 5160 declares 30 slots', () => {
  assert.equal(AVERY_5160.cols * AVERY_5160.rows, 30);
});
test('Avery 5160 horizontal math fits 8.5in exactly', () => {
  const used =
    AVERY_5160.marginLeft * 2 +
    AVERY_5160.cols * AVERY_5160.labelWidth +
    (AVERY_5160.cols - 1) * AVERY_5160.gapX;
  near(used, inToPt(8.5), 1e-6);
});
test('Avery 5160 vertical math fits 11in exactly', () => {
  const used =
    AVERY_5160.marginTop * 2 +
    AVERY_5160.rows * AVERY_5160.labelHeight +
    (AVERY_5160.rows - 1) * AVERY_5160.gapY;
  near(used, inToPt(11), 1e-6);
});

/* ---------------- sheetLayout ---------------- */

const avery = sheetLayout(AVERY_5160);

test('sheetLayout returns 30 boxes', () => assert.equal(avery.length, 30));
test('first Avery box starts at 0.1875in / 0.5in', () => {
  near(avery[0].x, inToPt(0.1875));
  near(avery[0].y, inToPt(0.5));
});
test('Avery box sizes are 2.625 x 1 in', () => {
  near(avery[0].width, inToPt(2.625));
  near(avery[0].height, inToPt(1));
});
test('index 1 sits one gap to the right', () => {
  near(avery[1].x, inToPt(0.1875) + inToPt(2.625) + inToPt(0.125));
  near(avery[1].y, avery[0].y);
});
test('index 3 is the first label of row 1', () => {
  assert.equal(avery[3].row, 1);
  assert.equal(avery[3].col, 0);
  near(avery[3].y, inToPt(0.5) + inToPt(1));
});
test('every Avery box stays inside the page', () => {
  for (const b of avery) {
    assert.ok(b.x >= 0 && b.y >= 0);
    assert.ok(b.x + b.width <= PAGE_LETTER.width + 1e-6);
    assert.ok(b.y + b.height <= PAGE_LETTER.height + 1e-6);
  }
});
test('no two Avery boxes overlap', () => {
  for (let i = 0; i < avery.length; i += 1) {
    for (let j = i + 1; j < avery.length; j += 1) {
      const a = avery[i];
      const b = avery[j];
      const overlapX = a.x < b.x + b.width && b.x < a.x + a.width;
      const overlapY = a.y < b.y + b.height && b.y < a.y + a.height;
      assert.ok(!(overlapX && overlapY), `boxes ${i} and ${j} overlap`);
    }
  }
});
test('A4 4-up returns 4 boxes covering the page', () => {
  const four = sheetLayout(A4_4UP);
  assert.equal(four.length, 4);
  near(four[0].x, 0);
  near(four[0].y, 0);
  near(four[3].x + four[3].width, PAGE_A4.width, 1e-6);
  near(four[3].y + four[3].height, PAGE_A4.height, 1e-6);
});
test('sheetLayout rejects a grid wider than the page', () => {
  assert.throws(
    () =>
      sheetLayout({
        pageWidth: 100,
        pageHeight: 100,
        cols: 5,
        rows: 1,
        labelWidth: 30,
        labelHeight: 10,
      }),
    /wide/,
  );
});
test('sheetLayout rejects non-integer cols', () => {
  assert.throws(
    () =>
      sheetLayout({
        pageWidth: 600,
        pageHeight: 800,
        cols: 2.5,
        rows: 1,
        labelWidth: 10,
        labelHeight: 10,
      }),
    /integers/,
  );
});

/* ---------------- sheetsNeeded ---------------- */

test('sheetsNeeded rounds up', () => {
  assert.equal(sheetsNeeded(31, 30), 2);
  assert.equal(sheetsNeeded(30, 30), 1);
  assert.equal(sheetsNeeded(0, 30), 0);
  assert.equal(sheetsNeeded(45, 4), 12);
});
test('sheetsNeeded rejects bad perSheet', () => {
  assert.throws(() => sheetsNeeded(5, 0), /perSheet/);
});

/* ---------------- toPdfBox ---------------- */

test('toPdfBox flips the y axis', () => {
  const flipped = toPdfBox({ x: 10, y: 36, width: 100, height: 20 }, 792);
  assert.equal(flipped.x, 10);
  assert.equal(flipped.y, 792 - 36 - 20);
  assert.equal(flipped.width, 100);
  assert.equal(flipped.height, 20);
});
test('toPdfBox is reversible', () => {
  const box = { x: 13.5, y: 36, width: 189, height: 72 };
  const twice = toPdfBox(toPdfBox(box, 792), 792);
  near(twice.y, box.y);
});

/* ---------------- fitLabel ---------------- */

test('fitLabel contains (never crops) inside a 4x6 target', () => {
  const fit = fitLabel({ pageWidth: 595.28, pageHeight: 841.89 });
  assert.ok(fit.width <= inToPt(6) + 1e-6);
  assert.ok(fit.height <= inToPt(4) + 1e-6);
});
test('fitLabel preserves the source page aspect ratio', () => {
  const fit = fitLabel({ pageWidth: 400, pageHeight: 900 });
  near(fit.width / fit.height, 400 / 900, 1e-6);
});
test('fitLabel centres by default', () => {
  const fit = fitLabel({ pageWidth: 300, pageHeight: 300 });
  near(fit.x * 2 + fit.width, inToPt(6), 1e-6);
  near(fit.y * 2 + fit.height, inToPt(4), 1e-6);
});
test('fitLabel honours top-left anchor', () => {
  const fit = fitLabel({ pageWidth: 300, pageHeight: 300, anchor: 'top-left' });
  near(fit.x, 0);
  near(fit.y, 0);
});
test('fitLabel honours margin', () => {
  const fit = fitLabel({ pageWidth: 500, pageHeight: 500, anchor: 'top-left', margin: 6 });
  near(fit.x, 6);
  near(fit.y, 6);
  assert.ok(fit.width <= inToPt(6) - 12 + 1e-6);
  assert.ok(fit.height <= inToPt(4) - 12 + 1e-6);
});
test('fitLabel rejects an oversized margin', () => {
  assert.throws(() => fitLabel({ margin: 200 }), /margin/);
});

/* ---------------- snapBox ---------------- */

test('snapBox rounds to 2 decimals', () => {
  const snapped = snapBox({ x: 1.23456, y: 2.9999, width: 3.14159, height: 4.5 });
  assert.deepEqual(snapped, { x: 1.23, y: 3, width: 3.14, height: 4.5 });
});

/* ---------------- check digits ---------------- */

test('EAN-13 4006381333931 is valid', () => {
  assert.equal(gtinCheckDigit('400638133393'), 1);
  assert.ok(isValidGtin('4006381333931'));
});
test('UPC-A 036000291452 is valid', () => {
  assert.equal(gtinCheckDigit('03600029145'), 2);
  assert.ok(isValidGtin('036000291452'));
});
test('GTIN-14 00012345600012 is valid', () => {
  assert.equal(gtinCheckDigit('0001234560001'), 2);
  assert.ok(isValidGtin('00012345600012'));
});
test('GTIN-8 96385074 is valid', () => {
  assert.equal(gtinCheckDigit('9638507'), 4);
  assert.ok(isValidGtin('96385074'));
});
test('isValidGtin rejects a corrupt check digit', () => {
  assert.equal(isValidGtin('4006381333932'), false);
});
test('isValidGtin rejects wrong lengths', () => {
  assert.equal(isValidGtin('123'), false);
  assert.equal(isValidGtin('abc'), false);
});
test('withCheckDigit appends the right digit', () => {
  assert.equal(withCheckDigit('400638133393'), '4006381333931');
  assert.equal(withCheckDigit('03600029145'), '036000291452');
});
test('withCheckDigit rejects bad lengths', () => {
  assert.throws(() => withCheckDigit('1234'), /7, 11, 12 or 13/);
});
test('gtinCheckDigit ignores spaces and dashes', () => {
  assert.equal(gtinCheckDigit('400 638-133 393'), 1);
});
test('isFnskuLike matches Amazon X00 formats', () => {
  assert.ok(isFnskuLike('X001ABCDEF'));
  assert.equal(isFnskuLike('123456789'), false);
  assert.equal(isFnskuLike('X00'), false);
});

/* ---------------- sorting ---------------- */

test('naturalCompare orders SKU-2 before SKU-10', () => {
  assert.ok(naturalCompare('SKU-2', 'SKU-10') < 0);
  assert.ok(naturalCompare('SKU-10', 'SKU-2') > 0);
});
test('naturalCompare is case-insensitive for letters', () => {
  assert.equal(naturalCompare('abc', 'ABC'), 0);
});
test('naturalCompare handles pure numeric strings', () => {
  assert.ok(naturalCompare('9', '10') < 0);
});
test('sortPicklist does not mutate the input', () => {
  const input = [{ sku: 'B2' }, { sku: 'B10' }, { sku: 'A1' }];
  const snapshot = JSON.stringify(input);
  sortPicklist(input);
  assert.equal(JSON.stringify(input), snapshot);
});
test('sortPicklist returns natural ascending order', () => {
  const input = [{ sku: 'B10' }, { sku: 'A2' }, { sku: 'A10' }, { sku: 'A1' }];
  assert.deepEqual(
    sortPicklist(input).map((x) => x.sku),
    ['A1', 'A2', 'A10', 'B10'],
  );
});
test('sortPicklist supports descending', () => {
  const input = [{ sku: 'A1' }, { sku: 'A10' }];
  assert.deepEqual(
    sortPicklist(input, 'sku', 'desc').map((x) => x.sku),
    ['A10', 'A1'],
  );
});
test('sortPicklist accepts a key function', () => {
  const input = [{ code: 'Z9' }, { code: 'Z10' }];
  assert.deepEqual(
    sortPicklist(input, (x) => x.code).map((x) => x.code),
    ['Z9', 'Z10'],
  );
});
test('groupPicklist groups by key in natural group order', () => {
  const rows = [
    { bin: 'B10', sku: 'S1' },
    { bin: 'A2', sku: 'S10' },
    { bin: 'A2', sku: 'S2' },
    { bin: 'B1', sku: 'S3' },
  ];
  const grouped = groupPicklist(rows, 'bin');
  assert.deepEqual(Object.keys(grouped), ['A2', 'B1', 'B10']);
  assert.deepEqual(grouped.A2.map((r) => r.sku), ['S10', 'S2']);
});

test('groupPicklist supports a secondary sort key', () => {
  const rows = [
    { bin: 'A', sku: 'S10' },
    { bin: 'A', sku: 'S2' },
    { bin: 'B', sku: 'S1' },
  ];
  const grouped = groupPicklist(rows, 'bin', 'sku');
  assert.deepEqual(grouped.A.map((r) => r.sku), ['S2', 'S10']);
});

/* ---------------- CSV ---------------- */

test('parseCsv handles quoted commas', () => {
  assert.deepEqual(parseCsv('a,b\n"x,1",y'), [
    ['a', 'b'],
    ['x,1', 'y'],
  ]);
});
test('parseCsv handles escaped quotes', () => {
  assert.deepEqual(parseCsv('a\n"he said ""hi"""'), [['a'], ['he said "hi"']]);
});
test('parseCsv handles a BOM and CRLF', () => {
  assert.deepEqual(parseCsv('\uFEFFsku,qty\r\nA1,3\r\n'), [
    ['sku', 'qty'],
    ['A1', '3'],
  ]);
});
test('parseCsvObjects maps the header row', () => {
  const rows = parseCsvObjects('sku,qty\nA1,3\nA2,5\n');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].sku, 'A1');
  assert.equal(rows[1].qty, '5');
});
test('parseCsv on empty input returns no rows', () => {
  assert.deepEqual(parseCsv(''), []);
});

/* ---------------- report ---------------- */

const total = passed + failures.length;
if (failures.length > 0) {
  console.error(`\n${failures.length}/${total} assertions FAILED:`);
  for (const f of failures) console.error(`  x ${f}`);
  process.exit(1);
}
console.log(`\n${passed}/${total} assertions passed — label-geometry OK\n`);
