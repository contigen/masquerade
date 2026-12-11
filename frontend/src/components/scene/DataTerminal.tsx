"use client";

import React, { memo, useRef, useState } from "react";
import { useFrame, ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";

interface DataTerminalProps {
  index: number;
  x: number;
  z: number;
  hacked: boolean;
  canHack: boolean;
  onHack: () => void;
}

// Shared pooled geometries & materials across all 4 holographic server kiosks
const T_GEO = {
  base: new THREE.BoxGeometry(0.66, 0.09, 0.66),
  pedestal: new THREE.BoxGeometry(0.42, 0.56, 0.32),
  rib: new THREE.BoxGeometry(0.04, 0.44, 0.22),
  cowl: new THREE.BoxGeometry(0.44, 0.14, 0.36),
  screen: new THREE.PlaneGeometry(0.34, 0.22),
  ledTop: new THREE.BoxGeometry(0.26, 0.025, 0.015),
  ledBot: new THREE.BoxGeometry(0.18, 0.02, 0.015),
  hackedRing: new THREE.TorusGeometry(0.19, 0.02, 10, 24),
  hackedCore: new THREE.OctahedronGeometry(0.09, 0),
  amberWire: new THREE.BoxGeometry(0.24, 0.24, 0.24),
  amberCore: new THREE.BoxGeometry(0.1, 0.1, 0.1),
  floorRing: new THREE.RingGeometry(0.4, 0.46, 24),
};

const T_MAT = {
  base: new THREE.MeshStandardMaterial({
    color: "#0e1522",
    roughness: 0.32,
    metalness: 0.68,
  }),
  pedestal: new THREE.MeshStandardMaterial({
    color: "#131c2e",
    roughness: 0.28,
    metalness: 0.72,
  }),
  rib: new THREE.MeshStandardMaterial({
    color: "#1e293b",
    roughness: 0.35,
    metalness: 0.78,
  }),
  cowl: new THREE.MeshStandardMaterial({
    color: "#172236",
    roughness: 0.26,
    metalness: 0.75,
  }),
  amberScreen: new THREE.MeshStandardMaterial({
    color: "#F59E0B",
    emissive: "#F59E0B",
    emissiveIntensity: 1.9,
    toneMapped: false,
  }),
  amberScreenHover: new THREE.MeshStandardMaterial({
    color: "#F59E0B",
    emissive: "#F59E0B",
    emissiveIntensity: 2.8,
    toneMapped: false,
  }),
  emeraldScreen: new THREE.MeshStandardMaterial({
    color: "#10B981",
    emissive: "#10B981",
    emissiveIntensity: 1.9,
    toneMapped: false,
  }),
  amberLed: new THREE.MeshStandardMaterial({
    color: "#F59E0B",
    emissive: "#F59E0B",
    emissiveIntensity: 1.5,
    toneMapped: false,
  }),
  emeraldLed: new THREE.MeshStandardMaterial({
    color: "#10B981",
    emissive: "#10B981",
    emissiveIntensity: 1.5,
    toneMapped: false,
  }),
  amberWire: new THREE.MeshStandardMaterial({
    color: "#F59E0B",
    emissive: "#F59E0B",
    emissiveIntensity: 1.95,
    wireframe: true,
    toneMapped: false,
  }),
  amberWireHover: new THREE.MeshStandardMaterial({
    color: "#F59E0B",
    emissive: "#F59E0B",
    emissiveIntensity: 2.8,
    wireframe: true,
    toneMapped: false,
  }),
  amberCore: new THREE.MeshStandardMaterial({
    color: "#FBBF24",
    emissive: "#F59E0B",
    emissiveIntensity: 1.6,
    transparent: true,
    opacity: 0.6,
    toneMapped: false,
  }),
  emeraldRing: new THREE.MeshStandardMaterial({
    color: "#10B981",
    emissive: "#10B981",
    emissiveIntensity: 2.2,
    toneMapped: false,
  }),
  emeraldCore: new THREE.MeshStandardMaterial({
    color: "#34D399",
    emissive: "#10B981",
    emissiveIntensity: 2.0,
    transparent: true,
    opacity: 0.85,
    toneMapped: false,
  }),
  floorRingIdle: new THREE.MeshStandardMaterial({
    color: "#F59E0B",
    emissive: "#F59E0B",
    emissiveIntensity: 1.9,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    toneMapped: false,
  }),
  floorRingHover: new THREE.MeshStandardMaterial({
    color: "#F59E0B",
    emissive: "#F59E0B",
    emissiveIntensity: 3.1,
    transparent: true,
    opacity: 0.95,
    side: THREE.DoubleSide,
    toneMapped: false,
  }),
};

/**
 * 3D Holographic Data Terminal Kiosk with pooled geometries/materials
 * and dynamic point light illuminating surrounding wet stone & spies.
 */
export const DataTerminal = memo(function DataTerminal({
  index,
  x,
  z,
  hacked,
  canHack,
  onHack,
}: DataTerminalProps) {
  const [hovered, setHovered] = useState(false);
  const holoRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const lightRef = useRef<THREE.PointLight>(null);

  const accentColor = hacked ? "#10B981" : "#F59E0B";
  const faceAngle = Math.atan2(3.5 - x, 3.5 - z);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const phase = index * 1.3;

    if (holoRef.current) {
      holoRef.current.rotation.y = t * (hacked ? 0.65 : 1.05) + phase;
      holoRef.current.rotation.x = hacked
        ? 0
        : Math.sin(t * 0.9 + phase) * 0.35;
      holoRef.current.position.y = 1.04 + Math.sin(t * 2.4 + phase) * 0.055;
    }

    if (ringRef.current) {
      ringRef.current.rotation.z = t * 1.1;
      const scale = hovered ? 1.08 : 1.0 + Math.sin(t * 4) * 0.04;
      ringRef.current.scale.set(scale, scale, 1);
    }

    if (lightRef.current) {
      lightRef.current.intensity = hacked
        ? 2.1 + Math.sin(t * 2 + phase) * 0.15
        : 2.2 + Math.sin(t * 3.5 + phase) * 0.35 + (hovered ? 0.7 : 0);
    }
  });

  const handleOver = (e: ThreeEvent<PointerEvent>) => {
    if (!canHack) return;
    e.stopPropagation();
    setHovered(true);
    document.body.style.cursor = "pointer";
  };

  const handleOut = (e: ThreeEvent<PointerEvent>) => {
    if (!canHack && !hovered) return;
    e.stopPropagation();
    setHovered(false);
    document.body.style.cursor = "default";
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (!canHack) return;
    e.stopPropagation();
    document.body.style.cursor = "default";
    onHack();
  };

  const screenMat = hacked
    ? T_MAT.emeraldScreen
    : hovered
    ? T_MAT.amberScreenHover
    : T_MAT.amberScreen;

  const ledMat = hacked ? T_MAT.emeraldLed : T_MAT.amberLed;

  return (
    <group
      position={[x, 0, z]}
      onPointerOver={handleOver}
      onPointerOut={handleOut}
      onClick={handleClick}
    >
      <pointLight
        ref={lightRef}
        position={[0, 1.08, 0]}
        color={accentColor}
        distance={4.5}
        decay={2}
        intensity={2.2}
      />

      <mesh
        geometry={T_GEO.base}
        material={T_MAT.base}
        position={[0, 0.045, 0]}
        castShadow
        receiveShadow
      />

      <group rotation={[0, faceAngle, 0]}>
        <mesh
          geometry={T_GEO.pedestal}
          material={T_MAT.pedestal}
          position={[0, 0.36, -0.04]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={T_GEO.rib}
          material={T_MAT.rib}
          position={[-0.225, 0.34, -0.04]}
          castShadow
        />
        <mesh
          geometry={T_GEO.rib}
          material={T_MAT.rib}
          position={[0.225, 0.34, -0.04]}
          castShadow
        />
        <mesh
          geometry={T_GEO.cowl}
          material={T_MAT.cowl}
          position={[0, 0.66, 0.03]}
          rotation={[0.45, 0, 0]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={T_GEO.screen}
          material={screenMat}
          position={[0, 0.725, 0.075]}
          rotation={[-1.12, 0, 0]}
        />
        <mesh
          geometry={T_GEO.ledTop}
          material={ledMat}
          position={[0, 0.4, 0.125]}
        />
        <mesh
          geometry={T_GEO.ledBot}
          material={ledMat}
          position={[0, 0.32, 0.125]}
        />
      </group>

      <group ref={holoRef} position={[0, 1.04, 0]}>
        {hacked ? (
          <>
            <mesh
              geometry={T_GEO.hackedRing}
              material={T_MAT.emeraldRing}
              rotation={[Math.PI / 6, 0, 0]}
            />
            <mesh geometry={T_GEO.hackedCore} material={T_MAT.emeraldCore} />
          </>
        ) : (
          <>
            <mesh
              geometry={T_GEO.amberWire}
              material={hovered ? T_MAT.amberWireHover : T_MAT.amberWire}
            />
            <mesh geometry={T_GEO.amberCore} material={T_MAT.amberCore} />
          </>
        )}
      </group>

      {canHack && !hacked && (
        <mesh
          ref={ringRef}
          geometry={T_GEO.floorRing}
          material={hovered ? T_MAT.floorRingHover : T_MAT.floorRingIdle}
          position={[0, 0.02, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
      )}
    </group>
  );
});
