/**
 * label-geometry
 * Zero-dependency geometry + check-digit helpers for shipping label sheets.
 *
 * All geometry is expressed in PDF points (1 pt = 1/72 inch) unless the name
 * says otherwise. Sheet coordinates are TOP-ORIGIN (y grows downward) because
 * that is how humans lay out label sheets; use `toPdfBox()` to flip into PDF
 * bottom-origin coordinates before drawing.
 *
 * Docs: https://sellerlabels.com
 * License: MIT
 */

/* ------------------------------------------------------------------ *
 * Units
 * ------------------------------------------------------------------ */

/** Millimetres -> PDF points. */
export const mmToPt = (mm) => (mm * 72) / 25.4;

/** Inches -> PDF points. */
export const inToPt = (inches) => inches * 72;

/** PDF points -> millimetres. */
export const ptToMm = (pt) => (pt * 25.4) / 72;

/** PDF points -> inches. */
export const ptToIn = (pt) => pt / 72;

/* ------------------------------------------------------------------ *
 * Sheet layouts
 * ------------------------------------------------------------------ */

/** US Letter, 8.5 x 11 in. */
export const PAGE_LETTER = Object.freeze({
  width: inToPt(8.5),
  height: inToPt(11),
});

/** A4, 210 x 297 mm. */
export const PAGE_A4 = Object.freeze({
  width: mmToPt(210),
  height: mmToPt(297),
});

/**
 * Avery 5160 compatible sheet: US Letter, 30 labels, 3 x 10.
 * Label 2.625 x 1 in, top margin 0.5 in, left margin 0.1875 in,
 * horizontal gap 0.125 in, no vertical gap.
 * Check: 0.1875*2 + 2.625*3 + 0.125*2 = 8.5 in exactly.
 */
export const AVERY_5160 = Object.freeze({
  name: 'Avery 5160',
  pageWidth: PAGE_LETTER.width,
  pageHeight: PAGE_LETTER.height,
  cols: 3,
  rows: 10,
  labelWidth: inToPt(2.625),
  labelHeight: inToPt(1),
  marginTop: inToPt(0.5),
  marginLeft: inToPt(0.1875),
  gapX: inToPt(0.125),
  gapY: 0,
});

/**
 * A4 split into four equal 105 x 148.5 mm blocks (2 x 2), the common
 * "4 labels per A4 sheet" layout for thermal printer substitutes.
 */
export const A4_4UP = Object.freeze({
  name: 'A4 4-up',
  pageWidth: PAGE_A4.width,
  pageHeight: PAGE_A4.height,
  cols: 2,
  rows: 2,
  labelWidth: mmToPt(105),
  labelHeight: mmToPt(148.5),
  marginTop: 0,
  marginLeft: 0,
  gapX: 0,
  gapY: 0,
});

/**
 * Build a full grid of label boxes for a sheet template.
 *
 * @param {object} template  Accepts AVERY_5160, A4_4UP or any object with the
 *                           same keys (pageWidth, pageHeight, cols, rows,
 *                           labelWidth, labelHeight, marginTop, marginLeft,
 *                           gapX, gapY).
 * @returns {{index:number,row:number,col:number,x:number,y:number,width:number,height:number}[]}
 *          One box per label, top-origin points.
 * @throws {RangeError} when the grid does not fit inside the page.
 */
export function sheetLayout(template) {
  const {
    pageWidth,
    pageHeight,
    cols,
    rows,
    labelWidth,
    labelHeight,
    marginTop = 0,
    marginLeft = 0,
    gapX = 0,
    gapY = 0,
  } = template || {};

  for (const [key, value] of Object.entries({
    pageWidth,
    pageHeight,
    cols,
    rows,
    labelWidth,
    labelHeight,
  })) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
      throw new RangeError(`sheetLayout: "${key}" must be a positive number`);
    }
  }
  if (!Number.isInteger(cols) || !Number.isInteger(rows)) {
    throw new RangeError('sheetLayout: "cols" and "rows" must be integers');
  }

  const usedWidth = marginLeft * 2 + cols * labelWidth + (cols - 1) * gapX;
  const usedHeight = marginTop * 2 + rows * labelHeight + (rows - 1) * gapY;

  if (usedWidth > pageWidth + 1e-6) {
    throw new RangeError(
      `sheetLayout: grid is ${usedWidth.toFixed(2)}pt wide but page is ${pageWidth.toFixed(2)}pt`,
    );
  }
  if (usedHeight > pageHeight + 1e-6) {
    throw new RangeError(
      `sheetLayout: grid is ${usedHeight.toFixed(2)}pt tall but page is ${pageHeight.toFixed(2)}pt`,
    );
  }

  const boxes = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      boxes.push({
        index: row * cols + col,
        row,
        col,
        x: marginLeft + col * (labelWidth + gapX),
        y: marginTop + row * (labelHeight + gapY),
        width: labelWidth,
        height: labelHeight,
      });
    }
  }
  return boxes;
}

/**
 * Number of sheets needed for `count` labels on a sheet with `perSheet` slots.
 * @param {number} count
 * @param {number} perSheet
 * @returns {number}
 */
export function sheetsNeeded(count, perSheet) {
  if (!Number.isInteger(count) || count < 0) {
    throw new RangeError('sheetsNeeded: "count" must be a non-negative integer');
  }
  if (!Number.isInteger(perSheet) || perSheet <= 0) {
    throw new RangeError('sheetsNeeded: "perSheet" must be a positive integer');
  }
  return Math.ceil(count / perSheet);
}

/**
 * Convert a top-origin box into a PDF bottom-origin rectangle.
 * Useful before calling `page.drawRectangle()` / `page.drawImage()`.
 *
 * @param {{x:number,y:number,width:number,height:number}} box
 * @param {number} pageHeight Page height in points.
 * @returns {{x:number,y:number,width:number,height:number}}
 */
export function toPdfBox(box, pageHeight) {
  if (!box || typeof box.x !== 'number' || typeof box.y !== 'number') {
    throw new TypeError('toPdfBox: box must have numeric x and y');
  }
  if (typeof pageHeight !== 'number' || !Number.isFinite(pageHeight)) {
    throw new TypeError('toPdfBox: pageHeight must be a finite number');
  }
  return {
    x: box.x,
    y: pageHeight - box.y - box.height,
    width: box.width,
    height: box.height,
  };
}

/* ------------------------------------------------------------------ *
 * 4x6 thermal crop
 * ------------------------------------------------------------------ */

/**
 * Fit a 4x6 in shipping label inside any PDF page and return the crop box.
 * Uniform scale (never distorts), centred by default.
 *
 * @param {object} opts
 * @param {number} [opts.pageWidth=inToPt(8.27)]   Source page width in points.
 * @param {number} [opts.pageHeight=inToPt(11.69)] Source page height in points.
 * @param {number} [opts.labelWidth=inToPt(6)]     Target label width in points.
 * @param {number} [opts.labelHeight=inToPt(4)]    Target label height in points.
 * @param {'center'|'top-left'|'top-right'|'bottom-left'|'bottom-right'} [opts.anchor='center']
 * @param {number} [opts.margin=0] Margin in points kept inside the label edge.
 * @returns {{x:number,y:number,width:number,height:number,scale:number}}
 */
export function fitLabel(opts = {}) {
  const {
    pageWidth = mmToPt(210),
    pageHeight = mmToPt(297),
    labelWidth = inToPt(6),
    labelHeight = inToPt(4),
    anchor = 'center',
    margin = 0,
  } = opts;

  if (labelWidth <= 0 || labelHeight <= 0) {
    throw new RangeError('fitLabel: labelWidth and labelHeight must be positive');
  }
  if (margin < 0 || margin * 2 >= labelWidth || margin * 2 >= labelHeight) {
    throw new RangeError('fitLabel: margin must be >= 0 and less than half the label');
  }

  const innerWidth = labelWidth - margin * 2;
  const innerHeight = labelHeight - margin * 2;
  // "Contain": scale the SOURCE PAGE down until it fits inside the label.
  // Uniform factor, so the page's aspect ratio is preserved exactly.
  const scale = Math.min(innerWidth / pageWidth, innerHeight / pageHeight);

  const width = pageWidth * scale;
  const height = pageHeight * scale;

  let x = (labelWidth - width) / 2;
  let y = (labelHeight - height) / 2;

  if (anchor.includes('left')) x = margin;
  if (anchor.includes('right')) x = labelWidth - width - margin;
  if (anchor.startsWith('top')) y = margin;
  if (anchor.startsWith('bottom')) y = labelHeight - height - margin;

  return { x, y, width, height, scale };
}

/**
 * Snap a hairline-close box onto the exact 4x6 grid. Printers drop sub-point
 * offsets; rounding to 0.01 pt keeps output identical between runs.
 * @param {{x:number,y:number,width:number,height:number}} box
 * @param {number} [precision=2]
 */
export function snapBox(box, precision = 2) {
  const f = 10 ** precision;
  const round = (n) => Math.round(n * f) / f;
  return {
    x: round(box.x),
    y: round(box.y),
    width: round(box.width),
    height: round(box.height),
  };
}

/* ------------------------------------------------------------------ *
 * GTIN check digits (UPC-A, EAN-13, GTIN-14 / ITF-14, GTIN-8)
 * ------------------------------------------------------------------ */

/**
 * GS1 mod-10 check digit for any GTIN body (digits WITHOUT the check digit).
 * Works for GTIN-8, UPC-A (11), EAN-13 (12), GTIN-14 (13).
 *
 * Weights alternate 3, 1, 3, 1 ... starting at 3 from the rightmost digit.
 *
 * @param {string|number} digits
 * @returns {number} check digit 0-9
 */
export function gtinCheckDigit(digits) {
  const body = String(digits).replace(/[\s-]/g, '');
  if (!/^\d+$/.test(body)) {
    throw new TypeError('gtinCheckDigit: input must contain digits only');
  }
  let sum = 0;
  let weight = 3;
  for (let i = body.length - 1; i >= 0; i -= 1) {
    sum += Number(body[i]) * weight;
    weight = weight === 3 ? 1 : 3;
  }
  return (10 - (sum % 10)) % 10;
}

/**
 * True when a full GTIN (with check digit) passes the mod-10 test.
 * @param {string|number} gtin
 * @returns {boolean}
 */
export function isValidGtin(gtin) {
  const value = String(gtin).replace(/[\s-]/g, '');
  if (!/^\d{8}$|^\d{12}$|^\d{13}$|^\d{14}$/.test(value)) return false;
  return gtinCheckDigit(value.slice(0, -1)) === Number(value.slice(-1));
}

/**
 * Append the correct check digit to a GTIN body.
 * @param {string|number} body
 * @returns {string}
 */
export function withCheckDigit(body) {
  const clean = String(body).replace(/[\s-]/g, '');
  if (!/^\d{7}$|^\d{11}$|^\d{12}$|^\d{13}$/.test(clean)) {
    throw new RangeError('withCheckDigit: body must be 7, 11, 12 or 13 digits');
  }
  return clean + gtinCheckDigit(clean);
}

/** Amazon FNSKU bodies are 12 chars (X00 prefix + 9). Check digit is optional. */
export function isFnskuLike(value) {
  return /^X00[A-Z0-9]{6,9}$/i.test(String(value).trim());
}

/* ------------------------------------------------------------------ *
 * Picklist / SKU sorting
 * ------------------------------------------------------------------ */

/**
 * Natural (human) comparator: "SKU-2" < "SKU-10", case-insensitive,
 * numeric chunks compared as numbers.
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
export function naturalCompare(a, b) {
  const ax = String(a ?? '').match(/(\d+|\D+)/g) || [];
  const bx = String(b ?? '').match(/(\d+|\D+)/g) || [];
  const len = Math.min(ax.length, bx.length);
  for (let i = 0; i < len; i += 1) {
    const an = ax[i];
    const bn = bx[i];
    const aNum = /^\d/.test(an);
    const bNum = /^\d/.test(bn);
    if (aNum && bNum) {
      const diff = Number(an) - Number(bn);
      if (diff !== 0) return diff;
      if (an.length !== bn.length) return an.length - bn.length;
    } else {
      const diff = an.toLowerCase().localeCompare(bn.toLowerCase());
      if (diff !== 0) return diff;
    }
  }
  return ax.length - bx.length;
}

/**
 * Sort a picklist by SKU (or any key) using natural order.
 * Returns a NEW array; never mutates the input.
 *
 * @template T
 * @param {T[]} items
 * @param {string|((item:T)=>string)} [key='sku']
 * @param {'asc'|'desc'} [direction='asc']
 * @returns {T[]}
 */
export function sortPicklist(items, key = 'sku', direction = 'asc') {
  if (!Array.isArray(items)) throw new TypeError('sortPicklist: items must be an array');
  const get = typeof key === 'function' ? key : (item) => item?.[key];
  const sorted = [...items].sort((a, b) => naturalCompare(get(a), get(b)));
  return direction === 'desc' ? sorted.reverse() : sorted;
}

/**
 * Group a picklist by a key (bins, zones, carriers...).
 * Groups come out in natural order of the group key. Inside each group the
 * original input order is kept unless you pass `sortBy` for a secondary sort.
 *
 * @template T
 * @param {T[]} items
 * @param {string|((item:T)=>string)} key       Grouping key.
 * @param {string|((item:T)=>string)} [sortBy]  Optional secondary sort key.
 * @returns {Record<string, T[]>}
 */
export function groupPicklist(items, key, sortBy) {
  if (!Array.isArray(items)) throw new TypeError('groupPicklist: items must be an array');
  const get = typeof key === 'function' ? key : (item) => item?.[key];
  const ordered = [...items].sort((a, b) => naturalCompare(get(a), get(b)));
  const out = {};
  for (const item of ordered) {
    const bucket = String(get(item) ?? '');
    (out[bucket] ||= []).push(item);
  }
  if (sortBy !== undefined) {
    for (const bucket of Object.keys(out)) {
      out[bucket] = sortPicklist(out[bucket], sortBy);
    }
  }
  return out;
}

/* ------------------------------------------------------------------ *
 * Bulk CSV helpers
 * ------------------------------------------------------------------ */

/**
 * Minimal RFC-4180 CSV parser: handles quoted fields, escaped quotes,
 * CRLF or LF, and a leading UTF-8 BOM.
 * @param {string} text
 * @returns {string[][]}
 */
export function parseCsv(text) {
  const src = String(text).replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;

  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\r') {
      // skip, handled by \n
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.length > 1 || (r[0] ?? '') !== '');
}

/**
 * Parse CSV into objects keyed by the header row.
 * @param {string} text
 * @param {{headers?: string[]}} [opts]
 * @returns {Record<string,string>[]}
 */
export function parseCsvObjects(text, opts = {}) {
  const rows = parseCsv(text);
  if (rows.length === 0) return [];
  const headers = (opts.headers || rows[0]).map((h) => h.trim());
  return rows.slice(opts.headers ? 0 : 1).map((row) => {
    const obj = {};
    headers.forEach((h, i) => {
      obj[h] = row[i] ?? '';
    });
    return obj;
  });
}

export default {
  mmToPt,
  inToPt,
  ptToMm,
  ptToIn,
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
};
