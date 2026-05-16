import type { jsPDF } from "jspdf";
import {
  buildPrintableGoreContent,
  type PrintableGoreContent,
  type PrintableSvgOptions,
} from "./GoreSvg";
import {
  LETTER_H_IN,
  LETTER_PRINT_MARGIN_IN,
  LETTER_W_IN,
  letterPrintableAreaIn,
} from "./units";

const REG_STROKE = 0.012;
const REG_LEN = 0.2;
const TILE_LABEL_SIZE = 0.11;
const TILE_META_SIZE = 0.085;

export interface LetterTileGrid {
  cols: number;
  rows: number;
  printableW: number;
  printableH: number;
  contentW: number;
  contentH: number;
  pageCount: number;
}

export function computeLetterTileGrid(contentW: number, contentH: number): LetterTileGrid {
  const { widthIn: printableW, heightIn: printableH } = letterPrintableAreaIn();
  const cols = Math.max(1, Math.ceil(contentW / printableW));
  const rows = Math.max(1, Math.ceil(contentH / printableH));
  return {
    cols,
    rows,
    printableW,
    printableH,
    contentW,
    contentH,
    pageCount: cols * rows,
  };
}

export function colLabel(colIndex: number): string {
  let n = colIndex;
  let s = "";
  do {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return s;
}

function tilePlacementLabel(row: number, col: number, grid: LetterTileGrid): string {
  const horiz =
    col === 0
      ? "left edge of strip"
      : col === grid.cols - 1
        ? "right edge of strip"
        : `to the right of column ${colLabel(col - 1)}`;
  const vert =
    row === 0
      ? "top (nose apex up)"
      : row === grid.rows - 1
        ? "bottom (tail apex down)"
        : `below row ${row}`;
  return `${horiz}; ${vert}`;
}

/** Registration crosses at printable-area corners (align when tiling). */
function registrationMarksSvg(margin: number, printableW: number, printableH: number): string {
  const corners = [
    [margin, margin],
    [margin + printableW, margin],
    [margin, margin + printableH],
    [margin + printableW, margin + printableH],
  ];
  const arms: string[] = [];
  for (const [cx, cy] of corners) {
    arms.push(
      `<line x1="${(cx - REG_LEN).toFixed(4)}" y1="${cy.toFixed(4)}" x2="${(cx + REG_LEN).toFixed(4)}" y2="${cy.toFixed(
        4
      )}" stroke="#c00" stroke-width="${REG_STROKE}" />`,
      `<line x1="${cx.toFixed(4)}" y1="${(cy - REG_LEN).toFixed(4)}" x2="${cx.toFixed(4)}" y2="${(cy + REG_LEN).toFixed(
        4
      )}" stroke="#c00" stroke-width="${REG_STROKE}" />`
    );
  }
  return arms.join("\n");
}

function tileCutGuidesSvg(
  margin: number,
  printableW: number,
  printableH: number,
  col: number,
  row: number,
  grid: LetterTileGrid
): string {
  const lines: string[] = [];
  const x0 = margin;
  const y0 = margin;
  const x1 = margin + printableW;
  const y1 = margin + printableH;
  const dash = 'stroke="#999" stroke-width="0.008" stroke-dasharray="0.06 0.05"';
  if (col < grid.cols - 1) {
    lines.push(`<line x1="${x1.toFixed(4)}" y1="${y0.toFixed(4)}" x2="${x1.toFixed(4)}" y2="${y1.toFixed(4)}" ${dash} />`);
  }
  if (row < grid.rows - 1) {
    lines.push(`<line x1="${x0.toFixed(4)}" y1="${y1.toFixed(4)}" x2="${x1.toFixed(4)}" y2="${y1.toFixed(4)}" ${dash} />`);
  }
  return lines.join("\n");
}

export function buildLetterTilePageSvg(
  content: PrintableGoreContent,
  grid: LetterTileGrid,
  col: number,
  row: number,
  pageIndex: number
): string {
  const m = LETTER_PRINT_MARGIN_IN;
  const { printableW, printableH } = grid;
  const tileLeft = col * printableW;
  const tileTop = row * printableH;
  const sheetNum = row * grid.cols + col + 1;
  const placement = tilePlacementLabel(row, col, grid);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${LETTER_W_IN}in" height="${LETTER_H_IN}in" viewBox="0 0 ${LETTER_W_IN} ${LETTER_H_IN}">
  <rect width="${LETTER_W_IN}" height="${LETTER_H_IN}" fill="#fff"/>
  <rect x="${m}" y="${m}" width="${printableW}" height="${printableH}" fill="#fff" stroke="#ddd" stroke-width="0.01"/>
  <g transform="translate(${m}, ${m})">
    <g transform="translate(${(-tileLeft).toFixed(4)}, ${(-tileTop).toFixed(4)})">
      ${content.body}
    </g>
  </g>
  ${registrationMarksSvg(m, printableW, printableH)}
  ${tileCutGuidesSvg(m, printableW, printableH, col, row, grid)}
  <text x="${(m + 0.08).toFixed(3)}" y="${(LETTER_H_IN - m - 0.12).toFixed(3)}" font-size="${TILE_LABEL_SIZE}" fill="#111" font-family="system-ui,sans-serif" font-weight="600">Sheet ${sheetNum} of ${grid.pageCount} · Row ${row + 1} · Col ${colLabel(col)}</text>
  <text x="${(m + 0.08).toFixed(3)}" y="${(LETTER_H_IN - m - 0.28).toFixed(3)}" font-size="${TILE_META_SIZE}" fill="#333" font-family="system-ui,sans-serif">1:1 · no scaling · ${placement}</text>
  <text x="${(m + 0.08).toFixed(3)}" y="${(LETTER_H_IN - m - 0.42).toFixed(3)}" font-size="${TILE_META_SIZE}" fill="#555" font-family="system-ui,sans-serif">Align red crosses with neighboring sheets; trim along dashed edges if needed.</text>
  <text x="${(m + printableW - 0.08).toFixed(3)}" y="${(m + 0.18).toFixed(3)}" font-size="${TILE_META_SIZE}" fill="#666" font-family="system-ui,sans-serif" text-anchor="end">p.${pageIndex + 2}</text>
</svg>`;
}

function parseSvgElement(svgString: string): SVGSVGElement {
  const doc = new DOMParser().parseFromString(svgString, "image/svg+xml");
  const err = doc.querySelector("parsererror");
  if (err) throw new Error("Invalid tile SVG");
  const el = doc.documentElement;
  if (!(el instanceof SVGSVGElement)) throw new Error("Expected SVG root");
  return el;
}

function addAssemblyGuidePage(doc: jsPDF, grid: LetterTileGrid, content: PrintableGoreContent): void {
  const m = 0.55;
  let y = 0.75;
  const line = (text: string, size = 10, bold = false) => {
    doc.setFontSize(size);
    doc.setFont("helvetica", bold ? "bold" : "normal");
    const lines = doc.splitTextToSize(text, LETTER_W_IN - 2 * m);
    doc.text(lines, m, y);
    y += (lines.length * size) / 72 + 0.12;
  };

  line("Gore strip — tiled letter pages (assembly guide)", 14, true);
  y += 0.05;
  line(
    `Pattern size ${grid.contentW.toFixed(3)} × ${grid.contentH.toFixed(3)} in at full scale. ` +
      `Each printed page shows ${grid.printableW.toFixed(2)} × ${grid.printableH.toFixed(2)} in of the pattern ` +
      `inside a ${LETTER_W_IN}×${LETTER_H_IN} in sheet (${LETTER_PRINT_MARGIN_IN} in margin per side). Nothing is shrunk.`,
    10
  );
  line(
    content.singleGore
      ? "Export: one gore strip width."
      : `Export: full rim row (${content.goreCount} gores).`,
    10
  );
  y += 0.08;
  line(`Grid: ${grid.cols} column(s) × ${grid.rows} row(s) = ${grid.pageCount} pattern page(s) (+ this guide).`, 10, true);
  line("Row 1 is the TOP of the flat pattern (nose apex up). Higher row numbers go DOWN toward the tail apex.", 10);
  line("Columns run left to right: A, B, C, … Place column B immediately to the right of column A, and so on.", 10);
  y += 0.08;
  line("How to assemble", 11, true);
  line(
    "1. Print all pattern pages at 100% scale (Actual size). Do not use “Fit to page” or scaling.",
    10
  );
  line(
    "2. Lay sheets on a flat surface in grid order: row 1 on top, last row on bottom; column A on the left.",
    10
  );
  line(
    "3. Match the red registration crosses where two sheets meet. Tape on the back along seams, or glue to a backing sheet.",
    10
  );
  line(
    "4. Gray dashed lines on a sheet edge mark where that page ends; you may trim the paper margin outside the pattern after alignment. The gore outline itself is the cut line for fabric.",
    10
  );
  y += 0.1;
  line("Sheet map (pattern pages only)", 11, true);
  const cellW = Math.min(1.15, (LETTER_W_IN - 2 * m) / grid.cols - 0.08);
  const cellH = Math.min(0.55, 3.2 / grid.rows);
  const mapTop = y + 0.15;
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      const sheetNum = r * grid.cols + c + 1;
      const x = m + c * (cellW + 0.1);
      const yy = mapTop + r * (cellH + 0.12);
      doc.setDrawColor(80);
      doc.rect(x, yy, cellW, cellH);
      doc.setFontSize(9);
      doc.setFont("helvetica", "bold");
      doc.text(String(sheetNum), x + cellW / 2, yy + cellH * 0.45, { align: "center" });
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
      doc.text(`R${r + 1}${colLabel(c)}`, x + cellW / 2, yy + cellH * 0.72, { align: "center" });
    }
  }
  if (grid.rows > 1) {
    doc.setFontSize(8);
    doc.text("↑ nose", m, mapTop - 0.08);
    doc.text("↓ tail", m, mapTop + grid.rows * (cellH + 0.12) + 0.05);
  }
}

export async function downloadGoreLetterPdf(options: PrintableSvgOptions): Promise<void> {
  const [{ jsPDF }, { svg2pdf }] = await Promise.all([import("jspdf"), import("svg2pdf.js")]);
  const content = buildPrintableGoreContent(options);
  const grid = computeLetterTileGrid(content.totalW, content.totalH);
  const doc = new jsPDF({
    unit: "in",
    format: "letter",
    orientation: "portrait",
    compress: true,
  });

  addAssemblyGuidePage(doc, grid, content);

  let pageIndex = 0;
  for (let row = 0; row < grid.rows; row++) {
    for (let col = 0; col < grid.cols; col++) {
      doc.addPage();
      const svgStr = buildLetterTilePageSvg(content, grid, col, row, pageIndex);
      const svgEl = parseSvgElement(svgStr);
      await svg2pdf(svgEl, doc, { x: 0, y: 0, width: LETTER_W_IN, height: LETTER_H_IN });
      pageIndex += 1;
    }
  }

  const layoutTag = content.singleGore ? "strip" : "row";
  const fname =
    `gore-${layoutTag}-letter-` +
    `${grid.cols}x${grid.rows}-` +
    `p${content.paperWidthIn.toFixed(1)}-` +
    `cyl${content.cylinderHeightIn.toFixed(2)}.pdf`;
  doc.save(fname);
}
