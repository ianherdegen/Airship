/** All linear values in inches in the UI. */
export const MM_PER_IN = 25.4;

/** Optional per-side inset on print SVG (in); default 0. */
export const PAD_PRINT_IN = 0;
export const PAD_SCREEN_IN = 6 / MM_PER_IN;

/**
 * Minimum total width for one rim row (in). Only needs to stay above zero so the implied radius is finite.
 * (Older builds used 4 in as a blunt guardrail; that blocked small models and narrow strips.)
 */
export const PAPER_W_MIN_IN = 0.1;
export const PAPER_W_MAX_IN = 120;

/** Vertical length of one gore strip (apex to rim on the pattern). */
export const GORE_H_MIN_IN = 0.08;
export const GORE_H_MAX_IN = 80;

/** Physical sheet height you’re budgeting (e.g. printer printable height). */
export const SHEET_H_MIN_IN = 0.5;
export const SHEET_H_MAX_IN = 120;

/** US Letter page and typical home-printer safe margin (per side). */
export const LETTER_W_IN = 8.5;
export const LETTER_H_IN = 11;
export const LETTER_PRINT_MARGIN_IN = 0.25;

export function letterPrintableAreaIn(): { widthIn: number; heightIn: number } {
  return {
    widthIn: LETTER_W_IN - 2 * LETTER_PRINT_MARGIN_IN,
    heightIn: LETTER_H_IN - 2 * LETTER_PRINT_MARGIN_IN,
  };
}

export function clampIn(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function fmtIn(value: number, fractionDigits = 3): string {
  return `${value.toFixed(fractionDigits)} in`;
}

/** Smallest strip height: absolute floor and a tiny fraction of rim radius. */
export function minGoreStripHeightIn(rimRadiusIn: number): number {
  if (!Number.isFinite(rimRadiusIn) || rimRadiusIn <= 0) return GORE_H_MIN_IN;
  return Math.max(GORE_H_MIN_IN, 0.02 * rimRadiusIn);
}

export function clampGoreStripHeightIn(rimRadiusIn: number, stripH: number): number {
  return clampIn(stripH, minGoreStripHeightIn(rimRadiusIn), GORE_H_MAX_IN);
}

/** Vertical inches available for cap + straight (sheet height minus top/bottom print margin). */
export function printableHeightIn(sheetHeightIn: number): number {
  return sheetHeightIn - 2 * PAD_PRINT_IN;
}

/** Straight cylindrical section height (in); must leave room for minimum gore strip. */
export function clampCylinderHeightIn(
  sheetHeightIn: number,
  goreStripHeightIn: number,
  cylinderHeightIn: number
): number {
  const inner = printableHeightIn(sheetHeightIn);
  const maxC = Math.max(0, inner - goreStripHeightIn);
  return clampIn(cylinderHeightIn, 0, maxC);
}

/** Clamp strip height to rim rules and so strip + cylinder fit vertically on the sheet. */
export function clampGoreStripHeightForSheet(
  rimRadiusIn: number,
  sheetHeightIn: number,
  stripH: number,
  cylinderHeightIn = 0
): number {
  const lo = minGoreStripHeightIn(rimRadiusIn);
  const hi = Math.min(
    GORE_H_MAX_IN,
    Math.max(lo, printableHeightIn(sheetHeightIn) - cylinderHeightIn)
  );
  return clampIn(stripH, lo, hi);
}

/** Minimum sheet height for given rim, optional cylinder, and minimum nose + tail strips. */
export function minSheetHeightInches(rimRadiusIn: number, cylinderHeightIn = 0): number {
  const hMin = minGoreStripHeightIn(rimRadiusIn);
  return 2 * hMin + cylinderHeightIn + 2 * PAD_PRINT_IN;
}

/**
 * Valid range for “inches of straight cylinder below the curved cap” (within printable sheet height).
 * Clamping to this range keeps curved cap height in [hMin, GORE_H_MAX] with cap + cylinder = printable height.
 */
export function feasibleStraightBelowCurveInRange(
  sheetHeightIn: number,
  rimRadiusIn: number
): { lo: number; hi: number } {
  const inner = printableHeightIn(sheetHeightIn);
  const hMin = minGoreStripHeightIn(rimRadiusIn);
  const hi = Math.max(0, inner - hMin);
  const lo = Math.min(hi, Math.max(0, inner - GORE_H_MAX_IN));
  return { lo, hi };
}

export function clampStraightBelowCurveIn(
  sheetHeightIn: number,
  rimRadiusIn: number,
  straightBelowCurveIn: number
): number {
  const { lo, hi } = feasibleStraightBelowCurveInRange(sheetHeightIn, rimRadiusIn);
  return clampIn(straightBelowCurveIn, lo, hi);
}

/** Curved cap height and straight section from sheet + rim + straight inches below the cap. */
export function goreCapAndCylinderFromSheet(
  sheetHeightIn: number,
  rimRadiusIn: number,
  straightBelowCurveIn: number
): { goreStripHeightIn: number; cylinderHeightIn: number } {
  const inner = printableHeightIn(sheetHeightIn);
  const cylinderHeightIn = clampStraightBelowCurveIn(sheetHeightIn, rimRadiusIn, straightBelowCurveIn);
  const goreStripHeightIn = inner - cylinderHeightIn;
  return { goreStripHeightIn, cylinderHeightIn };
}

/** Max cylinder height that still leaves room for minimum nose and tail caps. */
export function maxCylinderForFullAirshipIn(sheetHeightIn: number, rimRadiusIn: number): number {
  const inner = printableHeightIn(sheetHeightIn);
  const hMin = minGoreStripHeightIn(rimRadiusIn);
  return Math.max(0, inner - 2 * hMin);
}

/** Layout: nose cap + cylinder + tail cap = printable sheet height (each curved cap ≥ hMin when present). */
export function clampFullAirshipLayout(
  sheetHeightIn: number,
  rimRadiusIn: number,
  cylinderIn: number,
  noseCapIn: number
): { noseCapIn: number; cylinderIn: number; tailCapIn: number } {
  const inner = printableHeightIn(sheetHeightIn);
  const hMin = minGoreStripHeightIn(rimRadiusIn);
  const c = clampIn(cylinderIn, 0, maxCylinderForFullAirshipIn(sheetHeightIn, rimRadiusIn));
  const maxNose = inner - c - hMin;
  const n = clampIn(noseCapIn, hMin, Math.max(hMin, maxNose));
  const t = inner - c - n;
  return { noseCapIn: n, cylinderIn: c, tailCapIn: t };
}

/** Equal nose and tail caps; shrinks cylinder if needed so each cap ≥ hMin. */
export function clampSymmetricCapsLayout(
  sheetHeightIn: number,
  rimRadiusIn: number,
  cylinderIn: number
): { noseCapIn: number; cylinderIn: number; tailCapIn: number } {
  const inner = printableHeightIn(sheetHeightIn);
  const hMin = minGoreStripHeightIn(rimRadiusIn);
  let c = clampIn(cylinderIn, 0, maxCylinderForFullAirshipIn(sheetHeightIn, rimRadiusIn));
  let each = (inner - c) / 2;
  if (each < hMin) {
    c = inner - 2 * hMin;
    each = hMin;
  }
  return { noseCapIn: each, cylinderIn: c, tailCapIn: each };
}
