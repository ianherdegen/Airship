import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent, type WheelEvent } from "react";
import { DomeScene } from "./DomeScene";
import { FieldInfo } from "./FieldInfo";
import { GoreSvg, buildPrintableGoreContent, buildPrintableSvgString } from "./GoreSvg";
import { computeLetterTileGrid, downloadGoreLetterPdf } from "./goreLetterPdf";
import {
  goreBaseWidth,
  meridianLength,
  profileExponentFromT,
  profileTFromExponentK,
  rimRadiusFromPaperWidth,
  sheetUseMetrics,
} from "./goreMath";
import {
  LETTER_H_IN,
  LETTER_PRINT_MARGIN_IN,
  LETTER_W_IN,
  PAD_PRINT_IN,
  PAPER_W_MAX_IN,
  PAPER_W_MIN_IN,
  SHEET_H_MAX_IN,
  SHEET_H_MIN_IN,
  clampFullAirshipLayout,
  clampIn,
  clampSymmetricCapsLayout,
  fmtIn,
  letterPrintableAreaIn,
  maxCylinderForFullAirshipIn,
  minGoreStripHeightIn,
  minSheetHeightInches,
  printableHeightIn,
} from "./units";

const GORE_MIN = 8;
const GORE_MAX = 16;

const DEFAULT_PAPER_IN = 60;
const DEFAULT_GORE_COUNT = 10;
const DEFAULT_SHEET_HEIGHT_IN = 96;
const DEFAULT_MIDDLE_CYL_IN = 60;
const DEFAULT_NOSE_CAP_IN = 12;
const DEFAULT_PROFILE_K = 0.6;
const DEFAULT_PROFILE_T = profileTFromExponentK(DEFAULT_PROFILE_K);

function parseIn(raw: string): number | null {
  const v = parseFloat(raw);
  return Number.isFinite(v) ? v : null;
}

export default function App() {
  const [paperWidthIn, setPaperWidthIn] = useState(DEFAULT_PAPER_IN);
  const [goreCount, setGoreCount] = useState(DEFAULT_GORE_COUNT);
  const [symmetricCaps, setSymmetricCaps] = useState(false);
  const [middleCylinderIn, setMiddleCylinderIn] = useState(DEFAULT_MIDDLE_CYL_IN);
  const [noseCapIn, setNoseCapIn] = useState(DEFAULT_NOSE_CAP_IN);
  const [sheetHeightIn, setSheetHeightIn] = useState(DEFAULT_SHEET_HEIGHT_IN);
  const [profileT, setProfileT] = useState(DEFAULT_PROFILE_T);
  const [downloadOneGore, setDownloadOneGore] = useState(true);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [patternZoom, setPatternZoom] = useState(1);
  const [patternPan, setPatternPan] = useState({ x: 0, y: 0 });
  const patternPanDrag = useRef<{
    pointerId: number | null;
    startX: number;
    startY: number;
    ox: number;
    oy: number;
  }>({ pointerId: null, startX: 0, startY: 0, ox: 0, oy: 0 });

  const rimRadiusIn = useMemo(() => rimRadiusFromPaperWidth(paperWidthIn), [paperWidthIn]);
  const goreWidthIn = useMemo(() => goreBaseWidth(paperWidthIn, goreCount), [paperWidthIn, goreCount]);
  const profileK = useMemo(() => profileExponentFromT(profileT), [profileT]);
  const refMeridianIn = useMemo(() => meridianLength(rimRadiusIn), [rimRadiusIn]);

  const layout = useMemo(() => {
    if (symmetricCaps) {
      return clampSymmetricCapsLayout(sheetHeightIn, rimRadiusIn, middleCylinderIn);
    }
    return clampFullAirshipLayout(sheetHeightIn, rimRadiusIn, middleCylinderIn, noseCapIn);
  }, [sheetHeightIn, rimRadiusIn, symmetricCaps, middleCylinderIn, noseCapIn]);

  const { noseCapIn: noseH, cylinderIn: cylH, tailCapIn: tailH } = layout;

  useEffect(() => {
    if (Math.abs(layout.cylinderIn - middleCylinderIn) > 1e-6) {
      setMiddleCylinderIn(layout.cylinderIn);
    }
    if (!symmetricCaps && Math.abs(layout.noseCapIn - noseCapIn) > 1e-6) {
      setNoseCapIn(layout.noseCapIn);
    }
  }, [layout.cylinderIn, layout.noseCapIn, middleCylinderIn, noseCapIn, symmetricCaps]);

  const sheetUse = useMemo(
    () => sheetUseMetrics(paperWidthIn, goreCount, noseH, tailH, cylH, profileT, PAD_PRINT_IN),
    [cylH, goreCount, noseH, tailH, paperWidthIn, profileT]
  );

  const oneGoreSvgWidth = useMemo(() => sheetUse.goreRowWidth / goreCount, [goreCount, sheetUse.goreRowWidth]);

  const letterTilePlan = useMemo(() => {
    const content = buildPrintableGoreContent({
      paperWidthIn,
      goreCount,
      noseStripHeightIn: noseH,
      cylinderHeightIn: cylH,
      tailStripHeightIn: tailH,
      profileT,
      paddingIn: PAD_PRINT_IN,
      singleGore: downloadOneGore,
    });
    const grid = computeLetterTileGrid(content.totalW, content.totalH);
    const printable = letterPrintableAreaIn();
    return { content, grid, printable };
  }, [cylH, downloadOneGore, goreCount, noseH, paperWidthIn, profileT, tailH]);

  const previewRim = useMemo(() => 1, []);
  const previewNose = useMemo(
    () => (rimRadiusIn > 0 ? (noseH / rimRadiusIn) * previewRim : previewRim),
    [noseH, rimRadiusIn, previewRim]
  );
  const previewCylinder = useMemo(
    () => (rimRadiusIn > 0 ? (cylH / rimRadiusIn) * previewRim : 0),
    [cylH, rimRadiusIn, previewRim]
  );
  const previewTail = useMemo(
    () => (rimRadiusIn > 0 ? (tailH / rimRadiusIn) * previewRim : 0),
    [tailH, rimRadiusIn, previewRim]
  );

  const applyPaperWidthIn = useCallback((nextW: number) => {
    const w = clampIn(nextW, PAPER_W_MIN_IN, PAPER_W_MAX_IN);
    const r = rimRadiusFromPaperWidth(w);
    setPaperWidthIn(w);
    setSheetHeightIn((s) => Math.max(Math.max(SHEET_H_MIN_IN, minSheetHeightInches(r, 0)), s));
  }, []);

  const applySheetHeightIn = useCallback((nextH: number) => {
    const lo = Math.max(SHEET_H_MIN_IN, minSheetHeightInches(rimRadiusIn, 0));
    const s = clampIn(nextH, lo, SHEET_H_MAX_IN);
    setSheetHeightIn(s);
  }, [rimRadiusIn]);

  const applyMiddleCylinderIn = useCallback(
    (nextIn: number) => {
      if (!Number.isFinite(nextIn)) return;
      if (symmetricCaps) {
        const next = clampSymmetricCapsLayout(sheetHeightIn, rimRadiusIn, nextIn);
        setMiddleCylinderIn(next.cylinderIn);
      } else {
        const next = clampFullAirshipLayout(sheetHeightIn, rimRadiusIn, nextIn, noseCapIn);
        setMiddleCylinderIn(next.cylinderIn);
        setNoseCapIn(next.noseCapIn);
      }
    },
    [noseCapIn, sheetHeightIn, rimRadiusIn, symmetricCaps]
  );

  const applyNoseCapIn = useCallback(
    (nextIn: number) => {
      if (!Number.isFinite(nextIn) || symmetricCaps) return;
      const next = clampFullAirshipLayout(sheetHeightIn, rimRadiusIn, middleCylinderIn, nextIn);
      setMiddleCylinderIn(next.cylinderIn);
      setNoseCapIn(next.noseCapIn);
    },
    [middleCylinderIn, sheetHeightIn, rimRadiusIn, symmetricCaps]
  );

  const onPatternWheel = useCallback((e: WheelEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 0.9 : 1.11;
      setPatternZoom((z) => clampIn(z * factor, 0.3, 12));
    }
  }, []);

  const onPatternPanDown = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 || patternZoom <= 1.02) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      patternPanDrag.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        ox: patternPan.x,
        oy: patternPan.y,
      };
    },
    [patternPan.x, patternPan.y, patternZoom]
  );

  const onPatternPanMove = useCallback((e: PointerEvent<HTMLDivElement>) => {
    const d = patternPanDrag.current;
    if (d.pointerId !== e.pointerId) return;
    setPatternPan({
      x: d.ox + (e.clientX - d.startX),
      y: d.oy + (e.clientY - d.startY),
    });
  }, []);

  const onPatternPanUp = useCallback((e: PointerEvent<HTMLDivElement>) => {
    if (patternPanDrag.current.pointerId === e.pointerId) {
      patternPanDrag.current.pointerId = null;
    }
  }, []);

  const resetPatternView = useCallback(() => {
    setPatternZoom(1);
    setPatternPan({ x: 0, y: 0 });
  }, []);

  const downloadSvg = useCallback(() => {
    const svg = buildPrintableSvgString({
      paperWidthIn,
      goreCount,
      noseStripHeightIn: noseH,
      cylinderHeightIn: cylH,
      tailStripHeightIn: tailH,
      profileT,
      paddingIn: PAD_PRINT_IN,
      singleGore: downloadOneGore,
    });
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const layoutTag = downloadOneGore ? "strip" : "row";
    a.download = `gore-${layoutTag}-p${paperWidthIn.toFixed(1)}-cyl${cylH.toFixed(2)}-nose${noseH.toFixed(2)}-tail${tailH.toFixed(2)}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  }, [cylH, downloadOneGore, goreCount, noseH, paperWidthIn, profileT, tailH]);

  const downloadLetterPdf = useCallback(async () => {
    setPdfBusy(true);
    try {
      await downloadGoreLetterPdf({
        paperWidthIn,
        goreCount,
        noseStripHeightIn: noseH,
        cylinderHeightIn: cylH,
        tailStripHeightIn: tailH,
        profileT,
        paddingIn: PAD_PRINT_IN,
        singleGore: downloadOneGore,
      });
    } finally {
      setPdfBusy(false);
    }
  }, [cylH, downloadOneGore, goreCount, noseH, paperWidthIn, profileT, tailH]);

  const hMin = minGoreStripHeightIn(rimRadiusIn);
  const printableInner = printableHeightIn(sheetHeightIn);
  const sheetMin = Math.max(SHEET_H_MIN_IN, minSheetHeightInches(rimRadiusIn, 0));
  const maxCylIn = maxCylinderForFullAirshipIn(sheetHeightIn, rimRadiusIn);

  const cylStep = 0.05;
  const cylStepsMax = Math.max(0, Math.round(maxCylIn / cylStep));
  const cylSliderMax = Math.max(1, cylStepsMax);
  const cylStepIndex = Math.min(cylStepsMax, Math.max(0, Math.round(cylH / cylStep)));

  const innerAfterCyl = printableInner - cylH;
  const noseMaxIn = Math.max(hMin, innerAfterCyl - hMin);
  const noseSpan = Math.max(0, noseMaxIn - hMin);
  const noseStepsMax = Math.max(0, Math.round(noseSpan / cylStep));
  const noseSliderMax = Math.max(1, noseStepsMax);
  const noseStepIndex = Math.min(
    noseStepsMax,
    Math.max(0, Math.round((noseH - hMin) / cylStep))
  );

  return (
    <div className="app">
      <aside className="panel">
        <div>
          <h1>Airship gore pattern</h1>
          <p className="lede">
            One printable strip per gore: <strong>nose</strong> (apex up), <strong>cylindrical mid-body</strong>, and{" "}
            <strong>tail</strong> (apex down)—same gore count for an N-gon hull end-to-end. Sheet height budgets nose +
            middle + tail.
          </p>
        </div>

        <details className="panel-glossary">
          <summary>Terms &amp; how layout works</summary>
          <div className="definitions-inner">
            <dl className="definitions-plain">
              <dt>Sheet width and gore count</dt>
              <dd>
                Sheet width ÷ gores = <strong>each gore’s width at the full-diameter ring</strong>.{" "}
                <strong>R = width ÷ (2π)</strong>.
              </dd>
              <dt>Middle cylinder</dt>
              <dd>
                Straight section between the two curved caps on the flat pattern (constant width = rim width). In 3D
                this is the constant-radius body.
              </dd>
              <dt>Nose and tail caps</dt>
              <dd>
                Same profile law on both ends (mirrored on the hull). Use <strong>equal nose &amp; tail</strong> for
                a symmetric ship, or turn it off to bias length toward the nose or tail on the sheet.
              </dd>
            </dl>
          </div>
        </details>

        <div className="field-group">
          <div className="field-group-title-row">
            <h3 className="field-group-title">Sheet width and gores</h3>
            <FieldInfo label="About export width">
              <p>
                <strong>Row</strong> export is the full rim row width. <strong>Strip</strong> export is one gore wide
                (same pattern as any other gore). <strong>PDF (8.5×11 tiles)</strong> splits the same 1:1 geometry across
                letter pages with an assembly map (no scaling).
              </p>
            </FieldInfo>
          </div>
          <div className="field">
            <div className="field-label-row">
              <label htmlFor="paper">Sheet width for one gore row (in)</label>
              <FieldInfo label="About sheet width and R">
                <p>
                  Rim row width (full circle unfolded). Each gore’s width at the rim is sheet width ÷ gore count.{" "}
                  <strong>R = width ÷ (2π)</strong> if that row wrapped into a circle.
                </p>
              </FieldInfo>
            </div>
            <input
              id="paper"
              type="number"
              min={PAPER_W_MIN_IN}
              max={PAPER_W_MAX_IN}
              step={0.01}
              value={paperWidthIn}
              onChange={(e) => {
                const v = parseIn(e.target.value);
                if (v !== null) applyPaperWidthIn(v);
              }}
            />
            <p className="field-meta">
              Gore at rim: <strong>{fmtIn(goreWidthIn)}</strong> ({paperWidthIn.toFixed(2)} ÷ {goreCount}) · R{" "}
              <strong>{fmtIn(rimRadiusIn)}</strong>
            </p>
          </div>
          <div className="field">
            <div className="field-label-row">
              <label htmlFor="gores">Number of gores</label>
              <FieldInfo label="About gore count">
                <p>
                  More gores → narrower strips at the rim (same sheet width). Fewer gores → wider strips. Preview 3D
                  alternates strip colors by index.
                </p>
              </FieldInfo>
            </div>
            <div className="value-row">
              <span>{GORE_MIN}</span>
              <strong>{goreCount}</strong>
              <span>{GORE_MAX}</span>
            </div>
            <input
              id="gores"
              type="range"
              min={GORE_MIN}
              max={GORE_MAX}
              step={1}
              value={goreCount}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v)) setGoreCount(Math.min(GORE_MAX, Math.max(GORE_MIN, Math.round(v))));
              }}
            />
          </div>
          <p className="field-meta">
            {downloadOneGore ? (
              <>
                Strip export: <strong>{fmtIn(oneGoreSvgWidth, 3)}</strong> ×{" "}
                <strong>{fmtIn(sheetUse.printFileHeight, 3)}</strong>
              </>
            ) : (
              <>
                Row export: <strong>{fmtIn(sheetUse.printFileWidth, 3)}</strong> ×{" "}
                <strong>{fmtIn(sheetUse.printFileHeight, 3)}</strong>
              </>
            )}
          </p>
        </div>

        <div className="field-group">
          <h3 className="field-group-title">Full airship on one sheet</h3>
          <div className="field">
            <label className="download-option" style={{ marginBottom: "0.35rem" }}>
              <input
                type="checkbox"
                checked={symmetricCaps}
                onChange={(e) => {
                  const on = e.target.checked;
                  if (!on) {
                    const half = clampSymmetricCapsLayout(sheetHeightIn, rimRadiusIn, middleCylinderIn);
                    setNoseCapIn(half.noseCapIn);
                  }
                  setSymmetricCaps(on);
                  if (on) {
                    const next = clampSymmetricCapsLayout(sheetHeightIn, rimRadiusIn, middleCylinderIn);
                    setMiddleCylinderIn(next.cylinderIn);
                  }
                }}
              />
              <span>Equal nose &amp; tail cap height</span>
            </label>
            <div className="field-label-row">
              <label htmlFor="sheetH">Sheet height you’re using (in)</label>
              <FieldInfo label="About sheet height">
                <p>
                  Printable height = <strong>nose cap + middle + tail cap</strong> (minimum leaves room for the floor
                  height on each curved end).
                </p>
              </FieldInfo>
            </div>
            <input
              id="sheetH"
              type="number"
              min={sheetMin}
              max={SHEET_H_MAX_IN}
              step={0.01}
              value={sheetHeightIn}
              onChange={(e) => {
                const v = parseIn(e.target.value);
                if (v !== null) applySheetHeightIn(v);
              }}
            />
            <p className="field-meta">
              Min for this rim: <strong>{fmtIn(sheetMin)}</strong> · printable column{" "}
              <strong>{fmtIn(printableInner)}</strong>
            </p>
          </div>
          <div className="field">
            <div className="field-label-row">
              <label htmlFor="middleCyl">Middle cylinder on pattern (in)</label>
              <FieldInfo label="Middle section">
                <p>
                  Constant-width straight part between nose and tail curves. Larger middle → shorter caps for a fixed
                  sheet.
                </p>
              </FieldInfo>
            </div>
            <div className="value-row">
              <span>0</span>
              <strong>{fmtIn(cylH, 2)}</strong>
              <span>{fmtIn(maxCylIn, 2)}</span>
            </div>
            <input
              id="middleCyl"
              type="range"
              min={0}
              max={cylSliderMax}
              step={1}
              value={cylStepIndex}
              onChange={(e) => {
                const st = Math.min(Number(e.target.value), cylStepsMax);
                applyMiddleCylinderIn(Math.min(maxCylIn, st * cylStep));
              }}
            />
            <div className="field-exact-row">
              <label htmlFor="middleCylExact">Exact (in)</label>
              <input
                id="middleCylExact"
                type="number"
                min={0}
                max={maxCylIn}
                step={0.001}
                value={cylH}
                onChange={(e) => {
                  const v = parseIn(e.target.value);
                  if (v !== null) applyMiddleCylinderIn(v);
                }}
              />
            </div>
            <p className="field-meta">
              Allowed middle: <strong>0</strong> – <strong>{fmtIn(maxCylIn, 3)}</strong> (sheet must fit two minimum
              caps).
            </p>
          </div>
          {!symmetricCaps ? (
            <div className="field">
              <div className="field-label-row">
                <label htmlFor="noseCap">Nose cap height (in)</label>
                <FieldInfo label="Nose vs tail on sheet">
                  <p>
                    Tail height is whatever remains after nose and middle. Increase the nose cap to shorten the tail on
                    the same sheet.
                  </p>
                </FieldInfo>
              </div>
              <div className="value-row">
                <span>{fmtIn(hMin, 2)}</span>
                <strong>{fmtIn(noseH, 2)}</strong>
                <span>{fmtIn(noseMaxIn, 2)}</span>
              </div>
              <input
                id="noseCap"
                type="range"
                min={0}
                max={noseSliderMax}
                step={1}
                value={noseStepIndex}
                onChange={(e) => {
                  const st = Math.min(Number(e.target.value), noseStepsMax);
                  applyNoseCapIn(hMin + st * cylStep);
                }}
              />
              <div className="field-exact-row">
                <label htmlFor="noseCapExact">Exact (in)</label>
                <input
                  id="noseCapExact"
                  type="number"
                  min={hMin}
                  max={noseMaxIn}
                  step={0.001}
                  value={noseH}
                  onChange={(e) => {
                    const v = parseIn(e.target.value);
                    if (v !== null) applyNoseCapIn(v);
                  }}
                />
              </div>
              <p className="field-meta">
                Allowed nose: <strong>{fmtIn(hMin, 3)}</strong> – <strong>{fmtIn(noseMaxIn, 3)}</strong> · tail cap
                (derived): <strong>{fmtIn(tailH, 2)}</strong>
              </p>
            </div>
          ) : (
            <p className="field-meta">
              Nose &amp; tail each: <strong>{fmtIn(noseH, 2)}</strong> (matched)
            </p>
          )}
          <div className="field">
            <div className="field-label-row">
              <span className="field-label-like">Vertical print total</span>
              <FieldInfo label="Vertical layout">
                <p>
                  <strong>Nose</strong> + <strong>middle</strong> + <strong>tail</strong> equals the printable sheet
                  column.
                </p>
              </FieldInfo>
            </div>
            <p className="field-meta">
              {fmtIn(noseH)} + {fmtIn(cylH)} + {fmtIn(tailH)} = <strong>{fmtIn(sheetUse.printFileHeight)}</strong>
            </p>
          </div>
          <p className="field-meta">
            Curved floor each end ≥ <strong>{fmtIn(hMin)}</strong> · ref. hemisphere meridian{" "}
            <strong>{fmtIn(refMeridianIn)}</strong>
          </p>
        </div>

        <div className="field">
          <div className="field-label-row">
            <label htmlFor="profile">Silhouette — rounder ↔ pointier (nose &amp; tail)</label>
            <FieldInfo label="About silhouette exponent k">
              <p>
                The slider blends the profile exponent <strong>k</strong> on the width law: lower k → rounder
                silhouette, higher k → pointier. Applies the same law to nose and tail.
              </p>
            </FieldInfo>
          </div>
          <div className="value-row">
            <span>Rounder</span>
            <strong>k ≈ {profileK.toFixed(2)}</strong>
            <span>Pointier</span>
          </div>
          <input
            id="profile"
            type="range"
            min={0}
            max={100}
            value={Math.round(profileT * 100)}
            onChange={(e) => setProfileT(Number(e.target.value) / 100)}
          />
        </div>

        <div className="actions">
          <label className="download-option">
            <input
              type="checkbox"
              checked={downloadOneGore}
              onChange={(e) => setDownloadOneGore(e.target.checked)}
            />
            <span>Narrow SVG: one strip width (same gore shape)</span>
          </label>
          <button type="button" className="primary" onClick={downloadSvg}>
            Download SVG (print)
          </button>
          <button type="button" disabled={pdfBusy} onClick={() => void downloadLetterPdf()}>
            {pdfBusy ? "Building PDF…" : "Download PDF (8.5×11 tiles)"}
          </button>
          <p className="field-meta letter-tile-meta">
            Pattern <strong>{fmtIn(letterTilePlan.content.totalW, 2)}</strong> ×{" "}
            <strong>{fmtIn(letterTilePlan.content.totalH, 2)}</strong> at 1:1 →{" "}
            <strong>
              {letterTilePlan.grid.cols}×{letterTilePlan.grid.rows}
            </strong>{" "}
            letter page{letterTilePlan.grid.pageCount === 1 ? "" : "s"} (
            {letterTilePlan.printable.widthIn.toFixed(2)}×{letterTilePlan.printable.heightIn.toFixed(2)} in printable
            each, {LETTER_PRINT_MARGIN_IN} in margin on {LETTER_W_IN}×{LETTER_H_IN} in). PDF includes an assembly map;
            row 1 = nose up.
          </p>
        </div>
      </aside>

      <section className="pattern-wrap">
        <header>Flat pattern (screen preview)</header>
        <div className="pattern-toolbar">
          <span className="pattern-toolbar-label">Zoom</span>
          <button
            type="button"
            className="pattern-zoom-btn"
            aria-label="Zoom out"
            onClick={() => setPatternZoom((z) => clampIn(z / 1.25, 0.3, 12))}
          >
            −
          </button>
          <button
            type="button"
            className="pattern-zoom-btn"
            aria-label="Zoom in"
            onClick={() => setPatternZoom((z) => clampIn(z * 1.25, 0.3, 12))}
          >
            +
          </button>
          <button type="button" className="pattern-zoom-btn" onClick={resetPatternView}>
            Reset
          </button>
          <span className="pattern-zoom-readout">{Math.round(patternZoom * 100)}%</span>
          <span className="pattern-toolbar-hint">
            Wheel to scroll · Ctrl or ⌘ + wheel to zoom · drag pattern when zoomed
          </span>
        </div>
        <div
          className={`pattern-inner${patternZoom > 1.02 ? " pattern-inner--pannable" : ""}`}
          onWheel={onPatternWheel}
        >
          <div
            className="pattern-pannable"
            style={{
              transform: `translate(${patternPan.x}px, ${patternPan.y}px)`,
            }}
            onPointerDown={onPatternPanDown}
            onPointerMove={onPatternPanMove}
            onPointerUp={onPatternPanUp}
            onPointerCancel={onPatternPanUp}
          >
            <GoreSvg
              paperWidthIn={paperWidthIn}
              goreCount={goreCount}
              noseStripHeightIn={noseH}
              cylinderHeightIn={cylH}
              tailStripHeightIn={tailH}
              profileT={profileT}
              zoom={patternZoom}
              showSectionGuides
            />
          </div>
        </div>
      </section>

      <section className="viewport-wrap">
        <DomeScene
          rimRadius={previewRim}
          noseStripHeight={previewNose}
          cylinderHeight={previewCylinder}
          tailStripHeight={previewTail}
          goreCount={goreCount}
          profileExponentK={profileK}
        />
      </section>
    </div>
  );
}
