import { useLayoutEffect, useMemo } from "react";
import { Edges, Line } from "@react-three/drei";
import * as THREE from "three";
import { hullRadiusAtY } from "./goreMath";

const FIN_COLOR = "#7f8fa8";
const EDGE_COLOR = "#2a3348";
const RIDGE_COLOR = "#a8b4cc";

/** Radial lift so fin inner sits just outside the hull mesh (reduces z-fighting, reads as “on” the surface). */
function innerRadiusDraw(
  y: number,
  rimRadius: number,
  cylinderHeight: number,
  tailStripHeight: number,
  profileExponentK: number
): number {
  const r = hullRadiusAtY(y, rimRadius, cylinderHeight, tailStripHeight, profileExponentK);
  const bump = Math.max(rimRadius * 0.012, 0.004);
  return r + bump;
}

/** Cruciform fins: inboard edge on hull; outboard edge straight and parallel to hull axis (Y). */
export function buildCruciformFinGeometry(
  rimRadius: number,
  cylinderHeight: number,
  tailStripHeight: number,
  profileExponentK: number,
  finRootFromTip: number,
  finAft: number,
  finOutboard: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const yA = -cylinderHeight - tailStripHeight;

  const yHi = yA + finRootFromTip;
  let yLo = yHi - finAft;
  if (yLo < yA) yLo = yA;

  const addVert = (x: number, y: number, z: number): number => {
    const i = positions.length / 3;
    positions.push(x, y, z);
    return i;
  };

  const phis = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2];

  for (const phi of phis) {
    const c = Math.cos(phi);
    const s = Math.sin(phi);

    const riHi = innerRadiusDraw(yHi, rimRadius, cylinderHeight, tailStripHeight, profileExponentK);
    const riLo = innerRadiusDraw(yLo, rimRadius, cylinderHeight, tailStripHeight, profileExponentK);
    const roConst = riHi + finOutboard;

    const ir = addVert(riHi * c, yHi, riHi * s);
    const or = addVert(roConst * c, yHi, roConst * s);
    const ot = addVert(roConst * c, yLo, roConst * s);
    const it = addVert(riLo * c, yLo, riLo * s);

    indices.push(ir, or, ot, ir, ot, it);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function TailCruciformFinsMesh({
  rimRadius,
  cylinderHeight,
  tailStripHeight,
  profileExponentK,
  finRootFromTip,
  finAft,
  finOutboard,
  visible,
}: {
  rimRadius: number;
  cylinderHeight: number;
  tailStripHeight: number;
  profileExponentK: number;
  finRootFromTip: number;
  finAft: number;
  finOutboard: number;
  visible: boolean;
}) {
  const yA = -cylinderHeight - tailStripHeight;
  const yHi = yA + finRootFromTip;
  const yLo = Math.max(yA, yHi - finAft);

  const geom = useMemo(() => {
    return buildCruciformFinGeometry(
      rimRadius,
      cylinderHeight,
      tailStripHeight,
      profileExponentK,
      finRootFromTip,
      finAft,
      finOutboard
    );
  }, [rimRadius, cylinderHeight, tailStripHeight, profileExponentK, finRootFromTip, finAft, finOutboard]);

  useLayoutEffect(() => {
    return () => {
      geom.dispose();
    };
  }, [geom]);

  const ridgePoints = useMemo(() => {
    const phis = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2];
    return phis.map((phi) => {
      const c = Math.cos(phi);
      const s = Math.sin(phi);
      const riHi = innerRadiusDraw(yHi, rimRadius, cylinderHeight, tailStripHeight, profileExponentK);
      const riLo = innerRadiusDraw(yLo, rimRadius, cylinderHeight, tailStripHeight, profileExponentK);
      const roConst = riHi + finOutboard;
      const inner: [THREE.Vector3, THREE.Vector3] = [
        new THREE.Vector3(riHi * c, yHi, riHi * s),
        new THREE.Vector3(riLo * c, yLo, riLo * s),
      ];
      const outer: [THREE.Vector3, THREE.Vector3] = [
        new THREE.Vector3(roConst * c, yHi, roConst * s),
        new THREE.Vector3(roConst * c, yLo, roConst * s),
      ];
      return { inner, outer };
    });
  }, [finOutboard, rimRadius, cylinderHeight, tailStripHeight, profileExponentK, yHi, yLo]);

  if (!visible || rimRadius <= 0 || tailStripHeight <= 1e-8) return null;

  return (
    <group>
      <mesh geometry={geom} renderOrder={2}>
        <meshStandardMaterial
          color={FIN_COLOR}
          metalness={0.1}
          roughness={0.48}
          flatShading
          side={THREE.DoubleSide}
          polygonOffset
          polygonOffsetFactor={3}
          polygonOffsetUnits={3}
        />
        <Edges threshold={12} color={EDGE_COLOR} />
      </mesh>
      {ridgePoints.map(({ inner, outer }, i) => (
        <group key={i}>
          <Line points={inner} color={RIDGE_COLOR} lineWidth={1.5} />
          <Line points={outer} color={RIDGE_COLOR} lineWidth={1.25} transparent opacity={0.82} />
        </group>
      ))}
    </group>
  );
}
