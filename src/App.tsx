import { useCallback, useEffect, useMemo, useState, type WheelEvent } from "react";
import { DomeScene } from "./DomeScene";
import { FieldInfo } from "./FieldInfo";
import { GoreSvg, buildPrintableSvgString } from "./GoreSvg";
import {
  goreBaseWidth,
  meridianLength,
  profileExponentFromT,
  rimRadiusFromPaperWidth,
  sheetUseMetrics,
} from "./goreMath";
import {
  PAD_PRINT_IN,
  PAPER_W_MAX_IN,
  PAPER_W_MIN_IN,
  SHEET_H_MAX_IN,
  SHEET_H_MIN_IN,
  clampFullAirshipLayout,
  clampIn,
  clampSymmetricCapsLayout,
  fmtIn,
  maxCylinderForFullAirshipIn,
  minGoreStripHeightIn,
  minSheetHeightInches,
  printableHeightIn,
} from "./units";

const GORE_MIN = 8;
const GORE_MAX = 16;

const DEFAULT_PAPER_IN = 18;
const DEFAULT_GORE_COUNT = 12;

function initialSheetHeightIn(): number {
  const r = rimRadiusFromPaperWidth(DEFAULT_PAPER_IN);
  const hMin = minGoreStripHeightIn(r);
  const target = 2 * hMin + 0.35 + 0.55;
  return clampIn(target, Math.max(SHEET_H_MIN_IN, minSheetHeightInches(r, 0.35)), SHEET_H_MAX_IN);
}

const DEFAULT_PROFILE_T = 0.1935;

function parseIn(raw: string): number | null {
  const v = parseFloat(raw);
  return Number.isFinite(v) ? v : null;
}

export default function App() {
  const [paperWidthIn, setPaperWidthIn] = useState(DEFAULT_PAPER_IN);
  const [goreCount, setGoreCount] = useState(DEFAULT_GORE_COUNT);
  const [symmetricCaps, setSymmetricCaps] = useState(true);
  const [middleCylinderIn, setMiddleCylinderIn] = useState(0.35);
  const [noseCapIn, setNoseCapIn] = useState(() => {
    const r = rimRadiusFromPaperWidth(DEFAULT_PAPER_IN);
    const inner = printableHeightIn(initialSheetHeightIn());
    const hMin = minGoreStripHeightIn(r);
    const c = 0.35;
    const each = (inner - c) / 2;
    return Math.max(hMin, each);
  });
  const [sheetHeightIn, setSheetHeightIn] = useState(initialSheetHeightIn);
  const [profileT, setProfileT] = useState(DEFAULT_PROFILE_T);
  const [downloadOneGore, setDownloadOneGore] = useState(true);
  /** Tail fin preview (inches); clamped to hull geometry when passed to 3D. */
  const [finRootFromTipIn, setFinRootFromTipIn] = useState(0.72);
  const [finAftIn, setFinAftIn] = useState(0.62);
  const [finOutboardIn, setFinOutboardIn] = useState(0.55);
  const [patternZoom, setPatternZoom] = useState(1);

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

  const finPreview = useMemo(() => {
    if (rimRadiusIn <= 0) {
      return {
        rootP: 0,
        aftP: 0,
        outP: 0,
        rootMinIn: 0.02,
        rootMaxIn: 1,
        aftMinIn: 0.02,
        aftMaxIn: 1,
        outMinIn: 0.02,
        outMaxIn: 1,
      };
    }
    const rp = previewRim / rimRadiusIn;
    const tailP = previewTail;
    const cylP = previewCylinder;
    const eps = Math.max(0.02 * previewRim, 1e-4);
    const maxRootP = Math.max(tailP + cylP * 1.45, eps + 1e-6);
    const rootP = clampIn(finRootFromTipIn * rp, eps, maxRootP);
    const maxAftP = Math.max(eps, rootP - 0.014 * previewRim);
    const aftP = clampIn(finAftIn * rp, eps, maxAftP);
    const minOutP = Math.max(0.032 * previewRim, 1e-4);
    const maxOutP = previewRim * 2.05;
    const outP = clampIn(finOutboardIn * rp, minOutP, maxOutP);
    return {
      rootP,
      aftP,
      outP,
      rootMinIn: eps / rp,
      rootMaxIn: maxRootP / rp,
      aftMinIn: eps / rp,
      aftMaxIn: maxAftP / rp,
      outMinIn: minOutP / rp,
      outMaxIn: maxOutP / rp,
    };
  }, [finAftIn, finOutboardIn, finRootFromTipIn, previewCylinder, previewRim, previewTail, rimRadiusIn]);

  useEffect(() => {
    const rp = previewRim / Math.max(1e-9, rimRadiusIn);
    const rIn = finPreview.rootP / rp;
    const aIn = finPreview.aftP / rp;
    const oIn = finPreview.outP / rp;
    if (Math.abs(rIn - finRootFromTipIn) > 1e-5) setFinRootFromTipIn(rIn);
    if (Math.abs(aIn - finAftIn) > 1e-5) setFinAftIn(aIn);
    if (Math.abs(oIn - finOutboardIn) > 1e-5) setFinOutboardIn(oIn);
  }, [
    finAftIn,
    finOutboardIn,
    finPreview.aftP,
    finPreview.outP,
    finPreview.rootP,
    finRootFromTipIn,
    previewRim,
    rimRadiusIn,
  ]);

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
    e.preventDefault();
    const factor = e.deltaY > 0 ? 0.9 : 1.11;
    setPatternZoom((z) => clampIn(z * factor, 0.3, 12));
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
                (same pattern as any other gore).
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

        <div className="field-group">
          <h3 className="field-group-title">Tail fins (3D preview)</h3>
          <p className="field-meta" style={{ marginTop: 0 }}>
            Inner edge follows the tail meridian (same <strong>k</strong> as the hull) with a tiny standoff so fins
            read as glued on. Use the viewport checkbox to hide fins.
          </p>
          <div className="field">
            <div className="field-label-row">
              <label htmlFor="finRoot">Fin root — distance from tail tip along hull (in)</label>
              <FieldInfo label="Root distance from tail tip">
                <p>
                  Measured along the hull axis from the <strong>tail apex</strong> toward the nose. Larger values move
                  the fin “band” forward (onto the tail cone, then the cylinder). The four fins stay cruciform.
                </p>
              </FieldInfo>
            </div>
            <input
              id="finRoot"
              type="number"
              min={finPreview.rootMinIn}
              max={finPreview.rootMaxIn}
              step={0.01}
              value={finRootFromTipIn}
              onChange={(e) => {
                const v = parseIn(e.target.value);
                if (v !== null) setFinRootFromTipIn(clampIn(v, finPreview.rootMinIn, finPreview.rootMaxIn));
              }}
            />
            <p className="field-meta">
              Allowed: <strong>{fmtIn(finPreview.rootMinIn, 3)}</strong> – <strong>{fmtIn(finPreview.rootMaxIn, 3)}</strong>
            </p>
          </div>
          <div className="field">
            <div className="field-label-row">
              <label htmlFor="finAft">Fin span toward tail tip (in)</label>
              <FieldInfo label="Span toward tip">
                <p>
                  How far each fin runs from the root band toward the tail apex (along the hull). Limited so the fin
                  does not fold past the tip for the current root position.
                </p>
              </FieldInfo>
            </div>
            <input
              id="finAft"
              type="number"
              min={finPreview.aftMinIn}
              max={finPreview.aftMaxIn}
              step={0.01}
              value={finAftIn}
              onChange={(e) => {
                const v = parseIn(e.target.value);
                if (v !== null) setFinAftIn(clampIn(v, finPreview.aftMinIn, finPreview.aftMaxIn));
              }}
            />
            <p className="field-meta">
              Allowed: <strong>{fmtIn(finPreview.aftMinIn, 3)}</strong> – <strong>{fmtIn(finPreview.aftMaxIn, 3)}</strong>
            </p>
          </div>
          <div className="field">
            <div className="field-label-row">
              <label htmlFor="finOut">Fin outboard span (in)</label>
              <FieldInfo label="Outboard span">
                <p>
                  Perpendicular reach from the hull at the <strong>root</strong> (same for all four fins). The free
                  outboard edge stays <strong>straight and parallel to the hull axis</strong> (like a rib along the
                  blimp); only the inboard edge follows the tapering tail.
                </p>
              </FieldInfo>
            </div>
            <input
              id="finOut"
              type="number"
              min={finPreview.outMinIn}
              max={finPreview.outMaxIn}
              step={0.01}
              value={finOutboardIn}
              onChange={(e) => {
                const v = parseIn(e.target.value);
                if (v !== null) setFinOutboardIn(clampIn(v, finPreview.outMinIn, finPreview.outMaxIn));
              }}
            />
            <p className="field-meta">
              Allowed: <strong>{fmtIn(finPreview.outMinIn, 3)}</strong> – <strong>{fmtIn(finPreview.outMaxIn, 3)}</strong>
            </p>
          </div>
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
          <button type="button" className="pattern-zoom-btn" onClick={() => setPatternZoom(1)}>
            Reset
          </button>
          <span className="pattern-zoom-readout">{Math.round(patternZoom * 100)}%</span>
          <span className="pattern-toolbar-hint">Wheel over pattern to zoom</span>
        </div>
        <div className="pattern-inner" onWheel={onPatternWheel}>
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
      </section>

      <section className="viewport-wrap">
        <DomeScene
          rimRadius={previewRim}
          noseStripHeight={previewNose}
          cylinderHeight={previewCylinder}
          tailStripHeight={previewTail}
          goreCount={goreCount}
          profileExponentK={profileK}
          finRootFromTip={finPreview.rootP}
          finAft={finPreview.aftP}
          finOutboard={finPreview.outP}
        />
      </section>
    </div>
  );
}
