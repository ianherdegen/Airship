import { useLayoutEffect, useMemo, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { Edges, OrbitControls, PerspectiveCamera } from "@react-three/drei";
import * as THREE from "three";
import { FieldInfo } from "./FieldInfo";
import { buildFullAirshipGeometry, type PreviewRimMode } from "./goreMath";
import { TailCruciformFinsMesh } from "./TailFinsPreview";

/** Lay assembly on its side for preview (+90° around X). */
const PREVIEW_TILT_X = Math.PI / 2;

const PREVIEW_U_SEGS = 48;
const PREVIEW_V_SEGS = 24;

/** Matches flat pattern alternation (`GoreSvg`). */
const GORE_COLOR_A = new THREE.Color("#c8d4e8");
const GORE_COLOR_B = new THREE.Color("#b4c2dc");

function attachGoreVertexColors(
  geometry: THREE.BufferGeometry,
  goreCount: number,
  uSegs: number,
  vSegs: number
): void {
  const vertsU = uSegs + 1;
  const vertsV = vSegs + 1;
  const stride = vertsU * vertsV;
  const posAttr = geometry.getAttribute("position") as THREE.BufferAttribute;
  const n = posAttr.count;
  const colors = new Float32Array(n * 3);
  const block = goreCount * stride;
  for (let vi = 0; vi < n; vi++) {
    const g = Math.floor((vi % block) / stride);
    const c = g % 2 === 0 ? GORE_COLOR_A : GORE_COLOR_B;
    colors[vi * 3] = c.r;
    colors[vi * 3 + 1] = c.g;
    colors[vi * 3 + 2] = c.b;
  }
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
}

function DomeMesh({
  rimRadius,
  noseStripHeight,
  cylinderHeight,
  tailStripHeight,
  goreCount,
  profileExponentK,
  rimMode,
}: {
  rimRadius: number;
  noseStripHeight: number;
  cylinderHeight: number;
  tailStripHeight: number;
  goreCount: number;
  profileExponentK: number;
  rimMode: PreviewRimMode;
}) {
  const geom = useMemo(() => {
    const { positions, indices } = buildFullAirshipGeometry(
      rimRadius,
      noseStripHeight,
      cylinderHeight,
      tailStripHeight,
      goreCount,
      profileExponentK,
      PREVIEW_U_SEGS,
      PREVIEW_V_SEGS,
      rimMode
    );
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    g.setIndex(new THREE.BufferAttribute(indices, 1));
    g.computeVertexNormals();
    attachGoreVertexColors(g, goreCount, PREVIEW_U_SEGS, PREVIEW_V_SEGS);
    return g;
  }, [rimRadius, noseStripHeight, cylinderHeight, tailStripHeight, goreCount, profileExponentK, rimMode]);

  useLayoutEffect(() => {
    return () => {
      geom.dispose();
    };
  }, [geom]);

  return (
    <mesh geometry={geom}>
      <meshStandardMaterial
        color="#ffffff"
        metalness={0.12}
        roughness={0.45}
        flatShading={rimMode === "faceted"}
        side={THREE.DoubleSide}
        vertexColors
      />
      <Edges threshold={40} color="#1c2436" />
    </mesh>
  );
}

function SceneContent({
  rimRadius,
  noseStripHeight,
  cylinderHeight,
  tailStripHeight,
  goreCount,
  profileExponentK,
  rimMode,
  showTailFins,
  finRootFromTip,
  finAft,
  finOutboard,
}: {
  rimRadius: number;
  noseStripHeight: number;
  cylinderHeight: number;
  tailStripHeight: number;
  goreCount: number;
  profileExponentK: number;
  rimMode: PreviewRimMode;
  showTailFins: boolean;
  finRootFromTip: number;
  finAft: number;
  finOutboard: number;
}) {
  const axisLen = noseStripHeight + cylinderHeight + tailStripHeight;
  const span = Math.max(rimRadius, axisLen) * 2.5;
  const targetY = (noseStripHeight + (-cylinderHeight - tailStripHeight)) / 2;

  return (
    <>
      <PerspectiveCamera makeDefault position={[span * 0.85, span * 0.5, span * 0.95]} fov={42} />
      <color attach="background" args={["#0b0d12"]} />
      <ambientLight intensity={0.42} />
      <directionalLight position={[6, 10, 8]} intensity={0.95} />
      <directionalLight position={[-5, 3, -5]} intensity={0.32} />
      <group rotation={[PREVIEW_TILT_X, 0, 0]}>
        <DomeMesh
          rimRadius={rimRadius}
          noseStripHeight={noseStripHeight}
          cylinderHeight={cylinderHeight}
          tailStripHeight={tailStripHeight}
          goreCount={goreCount}
          profileExponentK={profileExponentK}
          rimMode={rimMode}
        />
        <TailCruciformFinsMesh
          rimRadius={rimRadius}
          cylinderHeight={cylinderHeight}
          tailStripHeight={tailStripHeight}
          profileExponentK={profileExponentK}
          finRootFromTip={finRootFromTip}
          finAft={finAft}
          finOutboard={finOutboard}
          visible={showTailFins}
        />
      </group>
      <OrbitControls
        enablePan
        panSpeed={0.75}
        rotateSpeed={0.9}
        minPolarAngle={0}
        maxPolarAngle={Math.PI}
        minAzimuthAngle={-Infinity}
        maxAzimuthAngle={Infinity}
        minDistance={Math.max(rimRadius, axisLen) * 1.05}
        maxDistance={Math.max(rimRadius, axisLen) * 14}
        target={[0, targetY, 0]}
      />
    </>
  );
}

export function DomeScene({
  rimRadius,
  noseStripHeight,
  cylinderHeight,
  tailStripHeight,
  goreCount,
  profileExponentK,
  finRootFromTip,
  finAft,
  finOutboard,
}: {
  rimRadius: number;
  noseStripHeight: number;
  cylinderHeight: number;
  tailStripHeight: number;
  goreCount: number;
  profileExponentK: number;
  finRootFromTip: number;
  finAft: number;
  finOutboard: number;
}) {
  const [rimMode, setRimMode] = useState<PreviewRimMode>("smooth");
  const [showTailFins, setShowTailFins] = useState(true);

  return (
    <div className="viewport-stage">
      <div className="viewport-chrome">
        <span className="viewport-chrome-title">3D preview — nose · body · tail (drag to orbit)</span>
        <div className="viewport-chrome-right">
          <div className="viewport-fins-toggle">
            <label>
              <input
                type="checkbox"
                checked={showTailFins}
                onChange={(e) => setShowTailFins(e.target.checked)}
              />
              <span>Tail fins (4×)</span>
            </label>
            <FieldInfo label="Tail fins vs gore pattern">
              <p>
                Four identical flat plates in a <strong>cruciform</strong> (+ from astern). Each fin’s inner edge
                follows the hull radius (tail meridian + cylinder) with a tiny standoff so it reads as mounted on the
                surface; light ridge lines mark the inner edge.
              </p>
              <p>
                <strong>Not part of the gore strip</strong> — the tail gore is still an axisymmetric developable cap.
                Use the left panel to set fin size and how far the root sits from the tail tip (inches). Cut fins from
                separate sheet stock for the model (same pattern ×4, rotated 90°).
              </p>
            </FieldInfo>
          </div>
          <div className="preview-rim-toggle" role="group" aria-label="How the rim is approximated in 3D">
            <button
              type="button"
              className={rimMode === "smooth" ? "is-active" : undefined}
              onClick={() => setRimMode("smooth")}
            >
              Smooth rim
            </button>
            <button
              type="button"
              className={rimMode === "faceted" ? "is-active" : undefined}
              onClick={() => setRimMode("faceted")}
            >
              Faceted (N-gon)
            </button>
          </div>
          <FieldInfo label="About smooth vs faceted 3D rim">
            <p>
              <strong>Smooth rim</strong> samples the circle at each height (continuous like a sewn envelope).
            </p>
            <p>
              <strong>Faceted</strong> draws each gore as a ruled strip between two rim meridians so the outline is a
              regular N-gon (e.g. decagon for 10 gores). Preview only — not the exact developable paper.
            </p>
          </FieldInfo>
        </div>
      </div>
      <Canvas className="viewport-canvas" dpr={[1, 2]} gl={{ antialias: true }}>
        <SceneContent
          rimRadius={rimRadius}
          noseStripHeight={noseStripHeight}
          cylinderHeight={cylinderHeight}
          tailStripHeight={tailStripHeight}
          goreCount={goreCount}
          profileExponentK={profileExponentK}
          rimMode={rimMode}
          showTailFins={showTailFins}
          finRootFromTip={finRootFromTip}
          finAft={finAft}
          finOutboard={finOutboard}
        />
      </Canvas>
    </div>
  );
}
