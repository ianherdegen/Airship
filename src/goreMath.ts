/** Rim radius when flat gore bases wrap a full circle: circumference = paper width. */
export function rimRadiusFromPaperWidth(paperWidth: number): number {
  return paperWidth / (2 * Math.PI);
}

/** Width of one gore at the rim (flat pattern), side by side on the sheet. */
export function goreBaseWidth(paperWidth: number, goreCount: number): number {
  return paperWidth / goreCount;
}

/** Slider endpoints for `profileExponentFromT` / `profileTFromExponentK`. */
const PROFILE_K_ROUND = 0.52;
const PROFILE_K_POINT = 3.05;

/**
 * profileT in [0, 1]: 0 = fuller / rounder silhouette, 1 = tighter / pointier.
 * Maps to exponent k on sin((π/2)·u) in the half-width law (k=1 is the classic hemisphere gore).
 */
export function profileExponentFromT(profileT: number): number {
  const t = Math.min(1, Math.max(0, profileT));
  return PROFILE_K_ROUND + t * (PROFILE_K_POINT - PROFILE_K_ROUND);
}

/** Inverse of `profileExponentFromT`: k in [kRound, kPoint] → profileT in [0, 1]. */
export function profileTFromExponentK(k: number): number {
  if (!Number.isFinite(k)) return 0;
  const span = PROFILE_K_POINT - PROFILE_K_ROUND;
  return Math.min(1, Math.max(0, (k - PROFILE_K_ROUND) / span));
}

/** Half-width of gore at normalized height u ∈ [0,1], apex u=0, rim u=1. */
export function halfGoreWidthAtU(
  u: number,
  rimRadius: number,
  goreCount: number,
  profileExponentK: number
): number {
  const sinLaw = Math.sin((Math.PI / 2) * u);
  return rimRadius * (Math.PI / goreCount) * Math.pow(sinLaw, profileExponentK);
}

/** Meridian arc for a full hemisphere of this rim (reference length). */
export function meridianLength(rimRadius: number): number {
  return rimRadius * (Math.PI / 2);
}

/** Flat layout metrics (export uses optional per-side inset; default is zero). */
export interface SheetUseMetrics {
  /** Rim row width — equals `paperWidth` when R is derived from it. */
  goreRowWidth: number;
  /** SVG width including any horizontal inset. */
  printFileWidth: number;
  /** Curved nose cap height on the flat pattern (in). */
  noseStripHeight: number;
  /** Curved tail cap height on the flat pattern (in). */
  tailStripHeight: number;
  /** Straight vertical cylinder between the two caps (in). */
  cylinderHeight: number;
  /** Nose + tail curved height (in). */
  curvedCapsHeight: number;
  /** Top + bottom inset total (in). */
  verticalPaddingTotal: number;
  /** Left + right inset total (in). */
  horizontalPaddingTotal: number;
  /** SVG height (nose + cylinder + tail + vertical inset). */
  printFileHeight: number;
}

export function sheetUseMetrics(
  paperWidthIn: number,
  goreCount: number,
  noseStripHeightIn: number,
  tailStripHeightIn: number,
  cylinderHeightIn: number,
  profileT: number,
  paddingIn: number
): SheetUseMetrics {
  const rimR = rimRadiusFromPaperWidth(paperWidthIn);
  const k = profileExponentFromT(profileT);
  const wb = halfGoreWidthAtU(1, rimR, goreCount, k);
  const goreRowWidth = 2 * goreCount * wb;
  const horizontalPaddingTotal = 2 * paddingIn;
  const verticalPaddingTotal = 2 * paddingIn;
  const curved = noseStripHeightIn + tailStripHeightIn;
  const bodyH = noseStripHeightIn + cylinderHeightIn + tailStripHeightIn;
  return {
    goreRowWidth,
    printFileWidth: goreRowWidth + horizontalPaddingTotal,
    noseStripHeight: noseStripHeightIn,
    tailStripHeight: tailStripHeightIn,
    cylinderHeight: cylinderHeightIn,
    curvedCapsHeight: curved,
    verticalPaddingTotal,
    horizontalPaddingTotal,
    printFileHeight: bodyH + verticalPaddingTotal,
  };
}

export interface Point3 {
  x: number;
  y: number;
  z: number;
}

/** 3D preview only: smooth circular cross-section vs chorded panels (N-gon rim). */
export type PreviewRimMode = "smooth" | "faceted";

/**
 * Radius of the axisymmetric hull in the xz plane at axis height y (same frame as `buildFullAirshipGeometry`):
 * cylinder at r=R for y ∈ (−cylinder, 0], tail cap for y ∈ [−cylinder−tail, −cylinder], nose not included below y>0.
 */
export function hullRadiusAtY(
  y: number,
  rimRadius: number,
  cylinderHeight: number,
  tailStripHeight: number,
  profileExponentK: number
): number {
  const yJ = -cylinderHeight;
  const yA = -cylinderHeight - tailStripHeight;
  if (tailStripHeight <= 1e-12) {
    if (y >= yJ - 1e-10) return rimRadius;
    return 0;
  }
  if (y >= yJ - 1e-10) return rimRadius;
  if (y <= yA + 1e-10) return 0;
  const uu = (yJ - y) / (yJ - yA);
  const sinLaw = Math.sin((Math.PI / 2) * (1 - uu));
  return rimRadius * Math.pow(sinLaw, profileExponentK);
}

/**
 * Dome-like surface of revolution matching the strip law: r(u)=R·sin(πu/2)^k,
 * y from apex (stripHeight) down to rim 0. Preview only (not a developable sphere unless k=1 and H=Rπ/2).
 */
export function pointLatheProfile(
  rimRadius: number,
  stripHeight: number,
  u: number,
  lambda: number,
  profileExponentK: number
): Point3 {
  const sinLaw = Math.sin((Math.PI / 2) * u);
  const r = rimRadius * Math.pow(sinLaw, profileExponentK);
  const y = stripHeight * (1 - u);
  return {
    x: r * Math.cos(lambda),
    y,
    z: r * Math.sin(lambda),
  };
}

/**
 * Same meridian law as `pointLatheProfile`, but each gore panel is ruled flat in plan:
 * straight chords between the two rim meridians (N-gon outline at each height instead of a circle).
 */
export function pointLatheProfileFaceted(
  rimRadius: number,
  stripHeight: number,
  u: number,
  v: number,
  goreIndex: number,
  goreCount: number,
  profileExponentK: number
): Point3 {
  const sinLaw = Math.sin((Math.PI / 2) * u);
  const r = rimRadius * Math.pow(sinLaw, profileExponentK);
  const y = stripHeight * (1 - u);
  const theta0 = (2 * Math.PI * goreIndex) / goreCount;
  const theta1 = (2 * Math.PI * (goreIndex + 1)) / goreCount;
  const xl = r * Math.cos(theta0);
  const zl = r * Math.sin(theta0);
  const xr = r * Math.cos(theta1);
  const zr = r * Math.sin(theta1);
  return {
    x: (1 - v) * xl + v * xr,
    y,
    z: (1 - v) * zl + v * zr,
  };
}

export function buildDomeGeometry(
  rimRadius: number,
  stripHeight: number,
  goreCount: number,
  profileExponentK: number,
  uSegs: number,
  vSegs: number,
  rimMode: PreviewRimMode = "smooth"
): { positions: Float32Array; indices: Uint32Array } {
  const vertsU = uSegs + 1;
  const vertsV = vSegs + 1;
  const vertCount = vertsU * vertsV * goreCount;
  const positions = new Float32Array(vertCount * 3);

  let vi = 0;
  for (let g = 0; g < goreCount; g++) {
    for (let j = 0; j < vertsV; j++) {
      const v = j / vSegs;
      for (let i = 0; i < vertsU; i++) {
        const u = i / uSegs;
        let p: Point3;
        if (rimMode === "faceted") {
          p = pointLatheProfileFaceted(rimRadius, stripHeight, u, v, g, goreCount, profileExponentK);
        } else {
          const lambda0 = (2 * Math.PI * g) / goreCount;
          const lambda = lambda0 + v * ((2 * Math.PI) / goreCount);
          p = pointLatheProfile(rimRadius, stripHeight, u, lambda, profileExponentK);
        }
        positions[vi * 3 + 0] = p.x;
        positions[vi * 3 + 1] = p.y;
        positions[vi * 3 + 2] = p.z;
        vi++;
      }
    }
  }

  const quadsPerGore = uSegs * vSegs;
  const indices = new Uint32Array(quadsPerGore * goreCount * 6);
  let ii = 0;
  const stride = vertsU * vertsV;
  for (let g = 0; g < goreCount; g++) {
    const base = g * stride;
    for (let j = 0; j < vSegs; j++) {
      for (let i = 0; i < uSegs; i++) {
        const a = base + j * vertsU + i;
        const b = base + j * vertsU + i + 1;
        const c = base + (j + 1) * vertsU + i + 1;
        const d = base + (j + 1) * vertsU + i;
        indices[ii++] = a;
        indices[ii++] = b;
        indices[ii++] = c;
        indices[ii++] = a;
        indices[ii++] = c;
        indices[ii++] = d;
      }
    }
  }

  return { positions, indices };
}


/**
 * Tail cap: same meridian law as the nose, but rim (r=R) meets the cylinder at y = -cylinderHeight
 * and the apex extends to y = -cylinderHeight - stripHeight.
 */
export function buildTailDomeGeometry(
  rimRadius: number,
  stripHeight: number,
  cylinderHeight: number,
  goreCount: number,
  profileExponentK: number,
  uSegs: number,
  vSegs: number,
  rimMode: PreviewRimMode = "smooth"
): { positions: Float32Array; indices: Uint32Array } {
  if (stripHeight <= 0) {
    return { positions: new Float32Array(0), indices: new Uint32Array(0) };
  }

  const vertsU = uSegs + 1;
  const vertsV = vSegs + 1;
  const vertCount = vertsU * vertsV * goreCount;
  const positions = new Float32Array(vertCount * 3);

  let vi = 0;
  for (let g = 0; g < goreCount; g++) {
    for (let j = 0; j < vertsV; j++) {
      const v = j / vSegs;
      for (let i = 0; i < vertsU; i++) {
        const u = i / uSegs;
        const sinLaw = Math.sin((Math.PI / 2) * (1 - u));
        const r = rimRadius * Math.pow(sinLaw, profileExponentK);
        const y = -cylinderHeight - stripHeight * u;
        let p: Point3;
        if (rimMode === "faceted") {
          const theta0 = (2 * Math.PI * g) / goreCount;
          const theta1 = (2 * Math.PI * (g + 1)) / goreCount;
          const xl = r * Math.cos(theta0);
          const zl = r * Math.sin(theta0);
          const xr = r * Math.cos(theta1);
          const zr = r * Math.sin(theta1);
          p = {
            x: (1 - v) * xl + v * xr,
            y,
            z: (1 - v) * zl + v * zr,
          };
        } else {
          const lambda0 = (2 * Math.PI * g) / goreCount;
          const lambda = lambda0 + v * ((2 * Math.PI) / goreCount);
          p = { x: r * Math.cos(lambda), y, z: r * Math.sin(lambda) };
        }
        positions[vi * 3 + 0] = p.x;
        positions[vi * 3 + 1] = p.y;
        positions[vi * 3 + 2] = p.z;
        vi++;
      }
    }
  }

  const quadsPerGore = uSegs * vSegs;
  const indices = new Uint32Array(quadsPerGore * goreCount * 6);
  let ii = 0;
  const stride = vertsU * vertsV;
  for (let g = 0; g < goreCount; g++) {
    const base = g * stride;
    for (let j = 0; j < vSegs; j++) {
      for (let i = 0; i < uSegs; i++) {
        const a = base + j * vertsU + i;
        const b = base + j * vertsU + i + 1;
        const c = base + (j + 1) * vertsU + i + 1;
        const d = base + (j + 1) * vertsU + i;
        indices[ii++] = a;
        indices[ii++] = b;
        indices[ii++] = c;
        indices[ii++] = a;
        indices[ii++] = c;
        indices[ii++] = d;
      }
    }
  }

  return { positions, indices };
}

/**
 * Vertical cylinder between y = -cylinderHeight (bottom) and y = 0 (rim meeting the cap).
 * Same N gore meridian seams as the cap.
 */
export function buildCylinderGoreGeometry(
  rimRadius: number,
  cylinderHeight: number,
  goreCount: number,
  uSegs: number,
  vSegs: number,
  rimMode: PreviewRimMode = "smooth"
): { positions: Float32Array; indices: Uint32Array } {
  if (cylinderHeight <= 0) {
    return { positions: new Float32Array(0), indices: new Uint32Array(0) };
  }

  const vertsU = uSegs + 1;
  const vertsV = vSegs + 1;
  const vertCount = vertsU * vertsV * goreCount;
  const positions = new Float32Array(vertCount * 3);

  let vi = 0;
  for (let g = 0; g < goreCount; g++) {
    for (let j = 0; j < vertsV; j++) {
      const v = j / vSegs;
      const theta0 = (2 * Math.PI * g) / goreCount;
      const theta1 = (2 * Math.PI * (g + 1)) / goreCount;
      for (let i = 0; i < vertsU; i++) {
        const t = i / uSegs;
        const y = -t * cylinderHeight;
        if (rimMode === "faceted") {
          const xl = rimRadius * Math.cos(theta0);
          const zl = rimRadius * Math.sin(theta0);
          const xr = rimRadius * Math.cos(theta1);
          const zr = rimRadius * Math.sin(theta1);
          positions[vi * 3 + 0] = (1 - v) * xl + v * xr;
          positions[vi * 3 + 1] = y;
          positions[vi * 3 + 2] = (1 - v) * zl + v * zr;
        } else {
          const lambda = theta0 + v * ((2 * Math.PI) / goreCount);
          positions[vi * 3 + 0] = rimRadius * Math.cos(lambda);
          positions[vi * 3 + 1] = y;
          positions[vi * 3 + 2] = rimRadius * Math.sin(lambda);
        }
        vi++;
      }
    }
  }

  const quadsPerGore = uSegs * vSegs;
  const indices = new Uint32Array(quadsPerGore * goreCount * 6);
  let ii = 0;
  const stride = vertsU * vertsV;
  for (let g = 0; g < goreCount; g++) {
    const base = g * stride;
    for (let j = 0; j < vSegs; j++) {
      for (let i = 0; i < uSegs; i++) {
        const a = base + j * vertsU + i;
        const b = base + j * vertsU + i + 1;
        const c = base + (j + 1) * vertsU + i + 1;
        const d = base + (j + 1) * vertsU + i;
        indices[ii++] = a;
        indices[ii++] = b;
        indices[ii++] = c;
        indices[ii++] = a;
        indices[ii++] = c;
        indices[ii++] = d;
      }
    }
  }

  return { positions, indices };
}


function mergeIndexedGeometries(
  a: { positions: Float32Array; indices: Uint32Array },
  b: { positions: Float32Array; indices: Uint32Array }
): { positions: Float32Array; indices: Uint32Array } {
  if (b.positions.length === 0) return a;
  if (a.positions.length === 0) return b;
  const vOff = a.positions.length / 3;
  const positions = new Float32Array(a.positions.length + b.positions.length);
  positions.set(a.positions, 0);
  positions.set(b.positions, a.positions.length);
  const indices = new Uint32Array(a.indices.length + b.indices.length);
  indices.set(a.indices, 0);
  for (let i = 0; i < b.indices.length; i++) {
    indices[a.indices.length + i] = b.indices[i] + vOff;
  }
  return { positions, indices };
}

export function buildFullAirshipGeometry(
  rimRadius: number,
  noseStripHeight: number,
  cylinderHeight: number,
  tailStripHeight: number,
  goreCount: number,
  profileExponentK: number,
  uSegs: number,
  vSegs: number,
  rimMode: PreviewRimMode = "smooth"
): { positions: Float32Array; indices: Uint32Array } {
  const nose = buildDomeGeometry(rimRadius, noseStripHeight, goreCount, profileExponentK, uSegs, vSegs, rimMode);
  const cyl = buildCylinderGoreGeometry(rimRadius, cylinderHeight, goreCount, uSegs, vSegs, rimMode);
  const tail = buildTailDomeGeometry(
    rimRadius,
    tailStripHeight,
    cylinderHeight,
    goreCount,
    profileExponentK,
    uSegs,
    vSegs,
    rimMode
  );
  return mergeIndexedGeometries(mergeIndexedGeometries(nose, cyl), tail);
}

/** Nose cap + cylinder only (tail strip height zero). */
export function buildCombinedDomeGeometry(
  rimRadius: number,
  stripHeight: number,
  cylinderHeight: number,
  goreCount: number,
  profileExponentK: number,
  uSegs: number,
  vSegs: number,
  rimMode: PreviewRimMode = "smooth"
): { positions: Float32Array; indices: Uint32Array } {
  return buildFullAirshipGeometry(
    rimRadius,
    stripHeight,
    cylinderHeight,
    0,
    goreCount,
    profileExponentK,
    uSegs,
    vSegs,
    rimMode
  );
}
