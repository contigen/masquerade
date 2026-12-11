"use client";

import React, { memo, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

interface BuildingSpec {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  topY: number;
  accent: "#0ea5e9" | "#f59e0b";
  strips: number;
  hasVent: boolean;
  hasSpire: boolean;
}

// Shared unit geometries for instanced skyline & corner streetlamps (allocated once)
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const SPIRE_GEO = new THREE.CylinderGeometry(0.025, 0.045, 1.2, 6);
const BEACON_GEO = new THREE.SphereGeometry(0.055, 8, 8);
const ABYSS_GEO = new THREE.PlaneGeometry(80, 80);
const PLAZA_CORE_GEO = new THREE.BoxGeometry(6.8, 7.8, 6.8);

const LAMP_PLINTH_GEO = new THREE.CylinderGeometry(0.1, 0.14, 0.28, 8);
const LAMP_POST_GEO = new THREE.CylinderGeometry(0.032, 0.048, 2.25, 8);
const LAMP_COLLAR_GEO = new THREE.CylinderGeometry(0.052, 0.052, 0.04, 8);
const LAMP_ARM_GEO = new THREE.BoxGeometry(0.05, 0.055, 0.58);
const LAMP_HOOD_GEO = new THREE.BoxGeometry(0.22, 0.075, 0.28);
const LAMP_DIFFUSER_GEO = new THREE.BoxGeometry(0.16, 0.025, 0.2);
const LAMP_CONE_GEO = new THREE.ConeGeometry(0.92, 2.42, 16, 1, true);

// Shared materials
const ABYSS_MAT = new THREE.MeshBasicMaterial({ color: "#020409" });
const CORE_MAT = new THREE.MeshStandardMaterial({
  color: "#050810",
  roughness: 0.7,
  metalness: 0.3,
});
const TOWER_MAT = new THREE.MeshStandardMaterial({
  color: "#ffffff",
  roughness: 0.55,
  metalness: 0.35,
});
const PARAPET_MAT = new THREE.MeshStandardMaterial({
  color: "#0d1526",
  roughness: 0.4,
  metalness: 0.5,
});
const VENT_MAT = new THREE.MeshStandardMaterial({
  color: "#0c1322",
  roughness: 0.45,
  metalness: 0.55,
});
const SPIRE_MAT = new THREE.MeshStandardMaterial({
  color: "#1e293b",
  roughness: 0.35,
  metalness: 0.8,
});
const CYAN_NEON_MAT = new THREE.MeshStandardMaterial({
  color: "#0ea5e9",
  emissive: "#0ea5e9",
  emissiveIntensity: 1.25,
  toneMapped: false,
});
const AMBER_NEON_MAT = new THREE.MeshStandardMaterial({
  color: "#f59e0b",
  emissive: "#f59e0b",
  emissiveIntensity: 1.25,
  toneMapped: false,
});
const CYAN_BEACON_MAT = new THREE.MeshStandardMaterial({
  color: "#0ea5e9",
  emissive: "#0ea5e9",
  emissiveIntensity: 1.6,
  toneMapped: false,
});
const AMBER_BEACON_MAT = new THREE.MeshStandardMaterial({
  color: "#f59e0b",
  emissive: "#f59e0b",
  emissiveIntensity: 1.6,
  toneMapped: false,
});
const LAMP_PLINTH_MAT = new THREE.MeshStandardMaterial({
  color: "#0f172a",
  roughness: 0.32,
  metalness: 0.78,
});
const LAMP_POST_MAT = new THREE.MeshStandardMaterial({
  color: "#141e30",
  roughness: 0.3,
  metalness: 0.82,
});
const LAMP_ARM_MAT = new THREE.MeshStandardMaterial({
  color: "#182438",
  roughness: 0.28,
  metalness: 0.85,
});
const LAMP_HOOD_MAT = new THREE.MeshStandardMaterial({
  color: "#1e293b",
  roughness: 0.28,
  metalness: 0.82,
});
const LAMP_COLLAR_MAT = new THREE.MeshStandardMaterial({
  color: "#0ea5e9",
  emissive: "#0ea5e9",
  emissiveIntensity: 1.1,
  toneMapped: false,
});
const LAMP_DIFFUSER_MAT = new THREE.MeshStandardMaterial({
  color: "#fef3c7",
  emissive: "#fde68a",
  emissiveIntensity: 2.6,
  toneMapped: false,
});
const LAMP_CONE_MAT = new THREE.MeshBasicMaterial({
  color: "#fef3c7",
  transparent: true,
  opacity: 0.055,
  side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});

const STREETLAMPS: readonly { x: number; z: number; angle: number }[] = [
  { x: -0.78, z: -0.78, angle: Math.PI / 4 },
  { x: 7.78, z: -0.78, angle: -Math.PI / 4 },
  { x: -0.78, z: 7.78, angle: (3 * Math.PI) / 4 },
  { x: 7.78, z: 7.78, angle: -(3 * Math.PI) / 4 },
];

/**
 * Instanced Midnight Neo-Noir Cityscape & 4 Corner Plaza Streetlamps.
 * Batches ~200+ skyline meshes into 8 static InstancedMeshes for minimal draw calls.
 */
export const CityBackdrop = memo(function CityBackdrop() {
  const layout = useMemo(() => {
    const raw: [
      number,
      number,
      number,
      number,
      number,
      number,
      "#0ea5e9" | "#f59e0b",
      number,
      boolean,
      boolean
    ][] = [
      // North-West & North skyline
      [-4.6, -4.4, 3.2, 3.0, 9.0, -1.1, "#0ea5e9", 4, true, true],
      [-0.8, -5.0, 2.8, 2.6, 8.2, -1.6, "#f59e0b", 3, true, false],
      [2.6, -5.4, 3.4, 2.8, 9.5, -0.95, "#0ea5e9", 4, false, true],
      [6.4, -4.8, 2.8, 2.8, 8.6, -1.4, "#0ea5e9", 3, true, false],
      [9.8, -4.2, 3.4, 3.2, 9.2, -1.05, "#f59e0b", 4, true, true],

      // West flank
      [-5.2, -0.8, 2.9, 3.2, 8.4, -1.35, "#f59e0b", 3, true, false],
      [-5.6, 2.8, 3.2, 3.0, 9.0, -1.0, "#0ea5e9", 4, false, true],
      [-5.0, 6.4, 2.8, 2.8, 8.0, -1.8, "#0ea5e9", 3, true, false],
      [-4.2, 9.8, 3.2, 3.0, 7.6, -2.3, "#f59e0b", 3, true, false],

      // East flank
      [11.4, -0.4, 3.0, 3.2, 8.8, -1.2, "#0ea5e9", 4, true, false],
      [11.8, 3.2, 3.2, 3.0, 8.2, -1.75, "#f59e0b", 3, false, true],
      [11.0, 6.8, 2.8, 2.9, 7.8, -2.1, "#0ea5e9", 3, true, false],
      [10.2, 10.4, 3.2, 3.2, 7.2, -2.7, "#0ea5e9", 2, false, false],

      // South foreground rooftops
      [-0.6, 11.4, 2.9, 2.6, 6.8, -2.6, "#0ea5e9", 3, true, false],
      [2.8, 11.8, 3.2, 2.8, 6.4, -3.0, "#f59e0b", 2, true, false],
      [6.4, 11.4, 2.9, 2.6, 6.6, -2.8, "#0ea5e9", 3, false, false],

      // Outer deep-city perimeter towers
      [-8.8, -7.2, 4.0, 3.8, 10.5, -1.4, "#0ea5e9", 4, false, true],
      [-2.0, -9.2, 3.8, 3.4, 10.0, -1.7, "#f59e0b", 3, true, false],
      [4.5, -9.4, 4.2, 3.6, 10.6, -1.25, "#0ea5e9", 4, false, true],
      [10.4, -8.4, 3.8, 3.6, 9.8, -1.8, "#0ea5e9", 3, true, false],
      [-9.2, 1.2, 3.6, 4.0, 9.4, -1.9, "#0ea5e9", 3, true, false],
      [15.2, 1.5, 3.8, 3.8, 9.2, -2.0, "#f59e0b", 3, true, false],
    ];

    const buildings: BuildingSpec[] = raw.map(
      ([x, z, w, d, h, topY, accent, strips, hasVent, hasSpire]) => ({
        x,
        z,
        w,
        d,
        h,
        topY,
        accent,
        strips,
        hasVent,
        hasSpire,
      })
    );

    const vents: { pos: [number, number, number]; scale: [number, number, number] }[] = [];
    const spires: [number, number, number][] = [];
    const cyanBeacons: [number, number, number][] = [];
    const amberBeacons: [number, number, number][] = [];
    const cyanStrips: { pos: [number, number, number]; scale: [number, number, number] }[] = [];
    const amberStrips: { pos: [number, number, number]; scale: [number, number, number] }[] = [];

    for (const b of buildings) {
      if (b.hasVent) {
        vents.push({
          pos: [b.x + b.w * 0.14, b.topY + 0.24, b.z - b.d * 0.12],
          scale: [b.w * 0.36, 0.28, b.d * 0.34],
        });
      }
      if (b.hasSpire) {
        const sx = b.x - b.w * 0.18;
        const sz = b.z + b.d * 0.16;
        spires.push([sx, b.topY + 0.65, sz]);
        if (b.accent === "#0ea5e9") {
          cyanBeacons.push([sx, b.topY + 1.27, sz]);
        } else {
          amberBeacons.push([sx, b.topY + 1.27, sz]);
        }
      }

      const targetStrips = b.accent === "#0ea5e9" ? cyanStrips : amberStrips;
      for (let s = 0; s < b.strips; s++) {
        const stripY = b.topY - 0.55 - s * 0.68;
        targetStrips.push({
          pos: [b.x, stripY, b.z + b.d / 2 + 0.015],
          scale: [b.w * 0.72, 0.055, 0.02],
        });
        targetStrips.push({
          pos: [b.x + b.w / 2 + 0.015, stripY, b.z],
          scale: [0.02, 0.055, b.d * 0.72],
        });
      }
    }

    return {
      buildings,
      vents,
      spires,
      cyanBeacons,
      amberBeacons,
      cyanStrips,
      amberStrips,
    };
  }, []);

  const shaftRef = useRef<THREE.InstancedMesh>(null);
  const parapetRef = useRef<THREE.InstancedMesh>(null);
  const ventRef = useRef<THREE.InstancedMesh>(null);
  const spireRef = useRef<THREE.InstancedMesh>(null);
  const cyanBeaconRef = useRef<THREE.InstancedMesh>(null);
  const amberBeaconRef = useRef<THREE.InstancedMesh>(null);
  const cyanStripRef = useRef<THREE.InstancedMesh>(null);
  const amberStripRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const colorEven = new THREE.Color("#070b14");
    const colorOdd = new THREE.Color("#090e1a");

    if (shaftRef.current && parapetRef.current) {
      layout.buildings.forEach((b, i) => {
        dummy.position.set(b.x, b.topY - b.h / 2, b.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(b.w, b.h, b.d);
        dummy.updateMatrix();
        shaftRef.current!.setMatrixAt(i, dummy.matrix);
        shaftRef.current!.setColorAt(i, i % 2 === 0 ? colorEven : colorOdd);

        dummy.position.set(b.x, b.topY + 0.05, b.z);
        dummy.scale.set(b.w + 0.08, 0.1, b.d + 0.08);
        dummy.updateMatrix();
        parapetRef.current!.setMatrixAt(i, dummy.matrix);
      });
      shaftRef.current.instanceMatrix.needsUpdate = true;
      if (shaftRef.current.instanceColor) {
        shaftRef.current.instanceColor.needsUpdate = true;
      }
      parapetRef.current.instanceMatrix.needsUpdate = true;
    }

    if (ventRef.current) {
      layout.vents.forEach((v, i) => {
        dummy.position.set(...v.pos);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(...v.scale);
        dummy.updateMatrix();
        ventRef.current!.setMatrixAt(i, dummy.matrix);
      });
      ventRef.current.instanceMatrix.needsUpdate = true;
    }

    if (spireRef.current) {
      layout.spires.forEach((pos, i) => {
        dummy.position.set(...pos);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        spireRef.current!.setMatrixAt(i, dummy.matrix);
      });
      spireRef.current.instanceMatrix.needsUpdate = true;
    }

    if (cyanBeaconRef.current) {
      layout.cyanBeacons.forEach((pos, i) => {
        dummy.position.set(...pos);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        cyanBeaconRef.current!.setMatrixAt(i, dummy.matrix);
      });
      cyanBeaconRef.current.instanceMatrix.needsUpdate = true;
    }

    if (amberBeaconRef.current) {
      layout.amberBeacons.forEach((pos, i) => {
        dummy.position.set(...pos);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        amberBeaconRef.current!.setMatrixAt(i, dummy.matrix);
      });
      amberBeaconRef.current.instanceMatrix.needsUpdate = true;
    }

    if (cyanStripRef.current) {
      layout.cyanStrips.forEach((st, i) => {
        dummy.position.set(...st.pos);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(...st.scale);
        dummy.updateMatrix();
        cyanStripRef.current!.setMatrixAt(i, dummy.matrix);
      });
      cyanStripRef.current.instanceMatrix.needsUpdate = true;
    }

    if (amberStripRef.current) {
      layout.amberStrips.forEach((st, i) => {
        dummy.position.set(...st.pos);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(...st.scale);
        dummy.updateMatrix();
        amberStripRef.current!.setMatrixAt(i, dummy.matrix);
      });
      amberStripRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [layout]);

  return (
    <group>
      {/* Deep abyss base */}
      <mesh
        geometry={ABYSS_GEO}
        material={ABYSS_MAT}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[3.5, -8.5, 3.5]}
      />

      {/* Structural support column beneath the elevated rooftop surveillance plaza */}
      <mesh
        geometry={PLAZA_CORE_GEO}
        material={CORE_MAT}
        position={[3.5, -4.6, 3.5]}
      />

      {/* 8 Static InstancedMeshes replacing ~200+ individual building draw calls */}
      <instancedMesh
        ref={shaftRef}
        args={[UNIT_BOX, TOWER_MAT, layout.buildings.length]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={parapetRef}
        args={[UNIT_BOX, PARAPET_MAT, layout.buildings.length]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={ventRef}
        args={[UNIT_BOX, VENT_MAT, layout.vents.length]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={spireRef}
        args={[SPIRE_GEO, SPIRE_MAT, layout.spires.length]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={cyanBeaconRef}
        args={[BEACON_GEO, CYAN_BEACON_MAT, layout.cyanBeacons.length]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={amberBeaconRef}
        args={[BEACON_GEO, AMBER_BEACON_MAT, layout.amberBeacons.length]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={cyanStripRef}
        args={[UNIT_BOX, CYAN_NEON_MAT, layout.cyanStrips.length]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={amberStripRef}
        args={[UNIT_BOX, AMBER_NEON_MAT, layout.amberStrips.length]}
        frustumCulled={false}
      />

      {/* 4 Sleek Neo-Noir Corner Streetlamps (shared geometries & materials) */}
      {STREETLAMPS.map((lamp, idx) => (
        <group
          key={idx}
          position={[lamp.x, 0, lamp.z]}
          rotation={[0, lamp.angle, 0]}
        >
          <mesh
            geometry={LAMP_PLINTH_GEO}
            material={LAMP_PLINTH_MAT}
            position={[0, 0.14, 0]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={LAMP_POST_GEO}
            material={LAMP_POST_MAT}
            position={[0, 1.35, 0]}
            castShadow
          />
          <mesh
            geometry={LAMP_COLLAR_GEO}
            material={LAMP_COLLAR_MAT}
            position={[0, 0.55, 0]}
          />
          <mesh
            geometry={LAMP_ARM_GEO}
            material={LAMP_ARM_MAT}
            position={[0, 2.52, 0.26]}
            rotation={[0.25, 0, 0]}
            castShadow
          />
          <mesh
            geometry={LAMP_HOOD_GEO}
            material={LAMP_HOOD_MAT}
            position={[0, 2.48, 0.5]}
            castShadow
          />
          <mesh
            geometry={LAMP_DIFFUSER_GEO}
            material={LAMP_DIFFUSER_MAT}
            position={[0, 2.435, 0.5]}
          />
          <mesh
            geometry={LAMP_CONE_GEO}
            material={LAMP_CONE_MAT}
            position={[0, 1.22, 0.5]}
          />
          <pointLight
            position={[0, 2.15, 0.5]}
            color="#fef3c7"
            intensity={2.4}
            distance={5.6}
            decay={2}
          />
        </group>
      ))}
    </group>
  );
});
