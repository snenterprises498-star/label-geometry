/** label-geometry — type definitions. Docs: https://sellerlabels.com */

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LabelBox extends Box {
  index: number;
  row: number;
  col: number;
}

export interface PageSize {
  readonly width: number;
  readonly height: number;
}

export interface SheetTemplate {
  name?: string;
  pageWidth: number;
  pageHeight: number;
  cols: number;
  rows: number;
  labelWidth: number;
  labelHeight: number;
  marginTop?: number;
  marginLeft?: number;
  gapX?: number;
  gapY?: number;
}

export type Anchor = 'center' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

export interface FitLabelOptions {
  pageWidth?: number;
  pageHeight?: number;
  labelWidth?: number;
  labelHeight?: number;
  anchor?: Anchor;
  margin?: number;
}

export interface FitLabelResult extends Box {
  scale: number;
}

export declare const mmToPt: (mm: number) => number;
export declare const inToPt: (inches: number) => number;
export declare const ptToMm: (pt: number) => number;
export declare const ptToIn: (pt: number) => number;

export declare const PAGE_LETTER: PageSize;
export declare const PAGE_A4: PageSize;
export declare const AVERY_5160: Readonly<Required<SheetTemplate>>;
export declare const A4_4UP: Readonly<Required<SheetTemplate>>;

export declare function sheetLayout(template: SheetTemplate): LabelBox[];
export declare function sheetsNeeded(count: number, perSheet: number): number;
export declare function toPdfBox(box: Box, pageHeight: number): Box;
export declare function fitLabel(opts?: FitLabelOptions): FitLabelResult;
export declare function snapBox(box: Box, precision?: number): Box;

export declare function gtinCheckDigit(digits: string | number): number;
export declare function isValidGtin(gtin: string | number): boolean;
export declare function withCheckDigit(body: string | number): string;
export declare function isFnskuLike(value: string): boolean;

export declare function naturalCompare(a: string, b: string): number;
export declare function sortPicklist<T>(
  items: T[],
  key?: string | ((item: T) => string),
  direction?: 'asc' | 'desc',
): T[];
export declare function groupPicklist<T>(
  items: T[],
  key: string | ((item: T) => string),
  sortBy?: string | ((item: T) => string),
): Record<string, T[]>;

export declare function parseCsv(text: string): string[][];
export declare function parseCsvObjects(
  text: string,
  opts?: { headers?: string[] },
): Record<string, string>[];

declare const _default: {
  mmToPt: typeof mmToPt;
  inToPt: typeof inToPt;
  ptToMm: typeof ptToMm;
  ptToIn: typeof ptToIn;
  PAGE_LETTER: PageSize;
  PAGE_A4: PageSize;
  AVERY_5160: Readonly<Required<SheetTemplate>>;
  A4_4UP: Readonly<Required<SheetTemplate>>;
  sheetLayout: typeof sheetLayout;
  sheetsNeeded: typeof sheetsNeeded;
  toPdfBox: typeof toPdfBox;
  fitLabel: typeof fitLabel;
  snapBox: typeof snapBox;
  gtinCheckDigit: typeof gtinCheckDigit;
  isValidGtin: typeof isValidGtin;
  withCheckDigit: typeof withCheckDigit;
  isFnskuLike: typeof isFnskuLike;
  naturalCompare: typeof naturalCompare;
  sortPicklist: typeof sortPicklist;
  groupPicklist: typeof groupPicklist;
  parseCsv: typeof parseCsv;
  parseCsvObjects: typeof parseCsvObjects;
};
export default _default;
