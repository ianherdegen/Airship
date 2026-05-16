import { halfGoreWidthAtU, profileExponentFromT, rimRadiusFromPaperWidth } from "./goreMath";
import { PAD_PRINT_IN, PAD_SCREEN_IN } from "./units";

const STEPS = 80;

const STROKE_OUTLINE = 0.004;
const STROKE_DASH = 0.003;
const DASH_ARRAY = "0.05 0.07";
const LABEL_SIZE = 0.12;

export interface GoreSvgProps {
  paperWidthIn: number;
  goreCount: number;
  /** Curved nose cap: apex at y=0 down to cylinder (in). */
  noseStripHeightIn: number;
  /** Straight cylindrical section (in). */
  cylinderHeightIn: number;
  /** Curved tail cap: cylinder bottom to tail apex (in). */
  tailStripHeightIn: number;
  profileT: number;
  paddingIn?: number;
  /** Screen preview: horizontal dashed boundaries + Nose / Middle / Tail labels. */
  showSectionGuides?: boolean;
  /** Screen preview: width multiplier (1 = default ~520px base width). */
  zoom?: number;
}

export interface PrintableSvgOptions extends GoreSvgProps {
  /** If true, export one strip width (same gore geometry as the row). */
  singleGore?: boolean;
}

/** Nose apex at y=0 → nose rim → cylinder → tail rim → tail apex. */
function buildFullGorePath(
  cx: number,
  rimRadius: number,
  noseStripHeight: number,
  cylinderHeight: number,
  tailStripHeight: number,
  goreCount: number,
  profileExponentK: number
): string {
  const ptsRight: { x: number; y: number }[] = [];
  const ptsLeft: { x: number; y: number }[] = [];
  for (let s = 0; s <= STEPS; s++) {
    const u = s / STEPS;
    const w = halfGoreWidthAtU(u, rimRadius, goreCount, profileExponentK);
    const y = u * noseStripHeight;
    ptsRight.push({ x: cx + w, y });
    ptsLeft.push({ x: cx - w, y });
  }

  const wb = halfGoreWidthAtU(1, rimRadius, goreCount, profileExponentK);
  const yNoseRim = noseStripHeight;
  const yCylBottom = noseStripHeight + cylinderHeight;

  const dRight = ptsRight
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(4)} ${p.y.toFixed(4)}`)
    .join(" ");

  const cylRight = cylinderHeight > 0 ? ` L ${(cx + wb).toFixed(4)} ${yCylBottom.toFixed(4)}` : "";

  let tailRight = "";
  let tailLeft = "";
  if (tailStripHeight > 0) {
    const tr: { x: number; y: number }[] = [];
    const tl: { x: number; y: number }[] = [];
    for (let s = 0; s <= STEPS; s++) {
      const f = s / STEPS;
      const u = 1 - f;
      const w = halfGoreWidthAtU(u, rimRadius, goreCount, profileExponentK);
      const y = yCylBottom + f * tailStripHeight;
      tr.push({ x: cx + w, y });
      tl.push({ x: cx - w, y });
    }
    tailRight = tr
      .slice(1)
      .map((p) => `L ${p.x.toFixed(4)} ${p.y.toFixed(4)}`)
      .join(" ");
    tailLeft = [...tl]
      .reverse()
      .slice(1)
      .map((p) => `L ${p.x.toFixed(4)} ${p.y.toFixed(4)}`)
      .join(" ");
  }

  const cylLeftUp =
    cylinderHeight > 0
      ? ` L ${(cx - wb).toFixed(4)} ${yCylBottom.toFixed(4)} L ${(cx - wb).toFixed(4)} ${yNoseRim.toFixed(4)}`
      : "";

  const leftNoseUp = [...ptsLeft]
    .reverse()
    .slice(cylinderHeight > 0 || tailStripHeight > 0 ? 1 : 0)
    .map((p) => `L ${p.x.toFixed(4)} ${p.y.toFixed(4)}`)
    .join(" ");

  const tailMid = [tailRight, tailLeft].filter(Boolean).join(" ");
  return `${dRight}${cylRight}${tailMid ? ` ${tailMid}` : ""}${cylLeftUp} ${leftNoseUp} Z`;
}

export interface PrintableGoreContent {
  totalW: number;
  totalH: number;
  goreCount: number;
  paperWidthIn: number;
  noseStripHeightIn: number;
  cylinderHeightIn: number;
  tailStripHeightIn: number;
  profileK: number;
  singleGore: boolean;
  /** SVG fragment: fills, guides, outlines (pattern coords, inches). */
  body: string;
}

export function buildPrintableGoreContent(props: PrintableSvgOptions): PrintableGoreContent {
  const {
    paperWidthIn,
    goreCount,
    noseStripHeightIn,
    cylinderHeightIn,
    tailStripHeightIn,
    profileT,
    paddingIn = PAD_PRINT_IN,
    singleGore = false,
  } = props;
  const rimR = rimRadiusFromPaperWidth(paperWidthIn);
  const k = profileExponentFromT(profileT);
  const wb = halfGoreWidthAtU(1, rimR, goreCount, k);
  const bodyH = noseStripHeightIn + cylinderHeightIn + tailStripHeightIn;
  const goresInFile = singleGore ? 1 : goreCount;
  const totalW = 2 * goresInFile * wb + 2 * paddingIn;
  const totalH = bodyH + 2 * paddingIn;

  const parallelsCap = [0.15, 0.3, 0.45, 0.6, 0.75, 0.9];
  const cylFracs = [0.25, 0.5, 0.75];

  const gorePaths: string[] = [];
  for (let kk = 0; kk < goresInFile; kk++) {
    const cx = paddingIn + wb + kk * 2 * wb;
    gorePaths.push(
      buildFullGorePath(cx, rimR, noseStripHeightIn, cylinderHeightIn, tailStripHeightIn, goreCount, k)
    );
  }
  const outlinePaths = gorePaths.map(
    (d) => `<path d="${d}" fill="none" stroke="#111" stroke-width="${STROKE_OUTLINE}" />`
  );

  const dashed: string[] = [];
  for (const u of parallelsCap) {
    const y = paddingIn + u * noseStripHeightIn;
    const w = halfGoreWidthAtU(u, rimR, goreCount, k);
    for (let kk = 0; kk < goresInFile; kk++) {
      const cx = paddingIn + wb + kk * 2 * wb;
      dashed.push(
        `<line x1="${(cx - w).toFixed(4)}" y1="${y.toFixed(4)}" x2="${(cx + w).toFixed(4)}" y2="${y.toFixed(
          4
        )}" stroke="#555" stroke-width="${STROKE_DASH}" stroke-dasharray="${DASH_ARRAY}" />`
      );
    }
  }
  if (tailStripHeightIn > 0) {
    const y0 = paddingIn + noseStripHeightIn + cylinderHeightIn;
    for (const u of parallelsCap) {
      const f = u;
      const y = y0 + f * tailStripHeightIn;
      const w = halfGoreWidthAtU(1 - f, rimR, goreCount, k);
      for (let kk = 0; kk < goresInFile; kk++) {
        const cx = paddingIn + wb + kk * 2 * wb;
        dashed.push(
          `<line x1="${(cx - w).toFixed(4)}" y1="${y.toFixed(4)}" x2="${(cx + w).toFixed(4)}" y2="${y.toFixed(
            4
          )}" stroke="#555" stroke-width="${STROKE_DASH}" stroke-dasharray="${DASH_ARRAY}" />`
        );
      }
    }
  }
  if (cylinderHeightIn > 0) {
    for (const f of cylFracs) {
      const y = paddingIn + noseStripHeightIn + f * cylinderHeightIn;
      for (let kk = 0; kk < goresInFile; kk++) {
        const cx = paddingIn + wb + kk * 2 * wb;
        dashed.push(
          `<line x1="${(cx - wb).toFixed(4)}" y1="${y.toFixed(4)}" x2="${(cx + wb).toFixed(4)}" y2="${y.toFixed(
            4
          )}" stroke="#666" stroke-width="${STROKE_DASH * 0.85}" stroke-dasharray="0.04 0.06" />`
        );
      }
    }
  }

  const fills = gorePaths
    .map(
      (d, i) =>
        `<path d="${d}" fill="${i % 2 === 0 ? "#f4f4f2" : "#eceae6"}" stroke="none" />`
    )
    .join("\n");

  const body = `${fills}
  ${dashed.join("\n")}
  ${outlinePaths.join("\n")}
  <text x="${(paddingIn + 0.02).toFixed(3)}" y="${(paddingIn + 0.14).toFixed(3)}" font-size="${LABEL_SIZE}" fill="#333" font-family="system-ui,sans-serif">${goreCount} gores · sheet ${paperWidthIn.toFixed(
    2
  )} in · nose ${noseStripHeightIn.toFixed(3)} · cyl ${cylinderHeightIn.toFixed(2)} · tail ${tailStripHeightIn.toFixed(
    3
  )} · k ${k.toFixed(2)}</text>`;

  return {
    totalW,
    totalH,
    goreCount,
    paperWidthIn,
    noseStripHeightIn,
    cylinderHeightIn,
    tailStripHeightIn,
    profileK: k,
    singleGore,
    body,
  };
}

export function buildPrintableSvgString(props: PrintableSvgOptions): string {
  const { totalW, totalH, body } = buildPrintableGoreContent(props);
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${totalW.toFixed(3)}in" height="${totalH.toFixed(
    3
  )}in" viewBox="0 0 ${totalW.toFixed(4)} ${totalH.toFixed(4)}">
  <rect width="100%" height="100%" fill="#fff"/>
  ${body}
</svg>`;
}

const SECTION_DASH = "0.07 0.06";
const SECTION_STROKE = 0.0035;
const SECTION_LABEL = 0.095;

export function GoreSvg(props: GoreSvgProps) {
  const {
    paperWidthIn,
    goreCount,
    noseStripHeightIn,
    cylinderHeightIn,
    tailStripHeightIn,
    profileT,
    paddingIn = PAD_SCREEN_IN,
    showSectionGuides = true,
    zoom = 1,
  } = props;
  const rimR = rimRadiusFromPaperWidth(paperWidthIn);
  const k = profileExponentFromT(profileT);
  const wb = halfGoreWidthAtU(1, rimR, goreCount, k);
  const bodyH = noseStripHeightIn + cylinderHeightIn + tailStripHeightIn;
  const scale = 1.15;
  const totalW = (2 * goreCount * wb + 2 * paddingIn) * scale;
  const totalH = (bodyH + 2 * paddingIn) * scale;
  const rowW = 2 * goreCount * wb;
  const yNoseRim = noseStripHeightIn;
  const yCylBottom = noseStripHeightIn + cylinderHeightIn;

  const parallelsCap = [0.15, 0.3, 0.45, 0.6, 0.75, 0.9];
  const cylFracs = [0.25, 0.5, 0.75];
  const yTail0 = noseStripHeightIn + cylinderHeightIn;

  const basePx = 520;
  const zoomedW = Math.round(basePx * Math.max(0.25, Math.min(12, zoom)));

  return (
    <svg
      viewBox={`0 0 ${totalW} ${totalH}`}
      style={{
        width: `${zoomedW}px`,
        maxWidth: zoom > 1.02 ? "none" : "min(100%, 920px)",
        height: "auto",
      }}
      aria-label="Gore pattern preview"
    >
      <rect width="100%" height="100%" fill="#1a1d26" rx="6" />
      <g transform={`translate(${paddingIn * scale} ${paddingIn * scale}) scale(${scale})`}>
        {Array.from({ length: goreCount }, (_, kk) => {
          const cx = wb + kk * 2 * wb;
          const d = buildFullGorePath(cx, rimR, noseStripHeightIn, cylinderHeightIn, tailStripHeightIn, goreCount, k);
          return (
            <path
              key={kk}
              d={d}
              fill={kk % 2 === 0 ? "#c8d4e8" : "#b4c2dc"}
              stroke="#0d1118"
              strokeWidth={0.004}
            />
          );
        })}
        {parallelsCap.flatMap((u) => {
          const y = u * noseStripHeightIn;
          const w = halfGoreWidthAtU(u, rimR, goreCount, k);
          return Array.from({ length: goreCount }, (_, kk) => {
            const cx = wb + kk * 2 * wb;
            return (
              <line
                key={`n-${u}-${kk}`}
                x1={cx - w}
                y1={y}
                x2={cx + w}
                y2={y}
                stroke="#3d4a63"
                strokeWidth={0.002}
                strokeDasharray="0.04 0.06"
              />
            );
          });
        })}
        {tailStripHeightIn > 0
          ? parallelsCap.flatMap((u) => {
              const f = u;
              const y = yTail0 + f * tailStripHeightIn;
              const w = halfGoreWidthAtU(1 - f, rimR, goreCount, k);
              return Array.from({ length: goreCount }, (_, kk) => {
                const cx = wb + kk * 2 * wb;
                return (
                  <line
                    key={`t-${u}-${kk}`}
                    x1={cx - w}
                    y1={y}
                    x2={cx + w}
                    y2={y}
                    stroke="#3d4a63"
                    strokeWidth={0.002}
                    strokeDasharray="0.04 0.06"
                  />
                );
              });
            })
          : null}
        {cylinderHeightIn > 0
          ? cylFracs.flatMap((f) => {
              const y = noseStripHeightIn + f * cylinderHeightIn;
              return Array.from({ length: goreCount }, (_, kk) => {
                const cx = wb + kk * 2 * wb;
                return (
                  <line
                    key={`cyl-${f}-${kk}`}
                    x1={cx - wb}
                    y1={y}
                    x2={cx + wb}
                    y2={y}
                    stroke="#4a5568"
                    strokeWidth={0.002}
                    strokeDasharray="0.04 0.06"
                  />
                );
              });
            })
          : null}
        {showSectionGuides ? (
          <g className="gore-section-guides" pointerEvents="none">
            {(cylinderHeightIn > 0 || tailStripHeightIn > 0) && noseStripHeightIn > 1e-6 ? (
              <line
                x1={0}
                y1={yNoseRim}
                x2={rowW}
                y2={yNoseRim}
                stroke="#e8b86c"
                strokeWidth={SECTION_STROKE}
                strokeDasharray={SECTION_DASH}
                opacity={0.92}
              />
            ) : null}
            {cylinderHeightIn > 0 && tailStripHeightIn > 0 ? (
              <line
                x1={0}
                y1={yCylBottom}
                x2={rowW}
                y2={yCylBottom}
                stroke="#e8b86c"
                strokeWidth={SECTION_STROKE}
                strokeDasharray={SECTION_DASH}
                opacity={0.92}
              />
            ) : null}
            {noseStripHeightIn > 1e-6 ? (
              <text
                x={0.06}
                y={yNoseRim * 0.5}
                fill="#f2dfb8"
                fontSize={SECTION_LABEL}
                fontFamily="system-ui, sans-serif"
                fontWeight={600}
                dominantBaseline="middle"
              >
                Nose
              </text>
            ) : null}
            {cylinderHeightIn > 1e-6 ? (
              <text
                x={0.06}
                y={yNoseRim + cylinderHeightIn * 0.5}
                fill="#f2dfb8"
                fontSize={SECTION_LABEL}
                fontFamily="system-ui, sans-serif"
                fontWeight={600}
                dominantBaseline="middle"
              >
                Middle
              </text>
            ) : null}
            {tailStripHeightIn > 1e-6 ? (
              <text
                x={0.06}
                y={yTail0 + tailStripHeightIn * 0.5}
                fill="#f2dfb8"
                fontSize={SECTION_LABEL}
                fontFamily="system-ui, sans-serif"
                fontWeight={600}
                dominantBaseline="middle"
              >
                Tail
              </text>
            ) : null}
          </g>
        ) : null}
      </g>
    </svg>
  );
}
