"use client";

import React, { memo, useEffect, useRef, useState } from "react";
import { useFrame, ThreeEvent } from "@react-three/fiber";
import { Billboard, Text } from "@react-three/drei";
import * as THREE from "three";

interface NoirAgentProps {
  agentId: number;
  targetX: number;
  targetZ: number;
  overlapOffsetX?: number;
  overlapOffsetZ?: number;
  isPlayer: boolean;
  isRevealedPlayer: boolean;
  isRevealedRogue: boolean;
  isPendingTag: boolean;
  canTag: boolean;
  showIdTag: boolean;
  blockchainView: boolean;
  onClickAgent: (agentId: number) => void;
}

const MOVE_DURATION_SEC = 0.45;
const CARDINAL_ANGLES = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2];

// -----------------------------------------------------------------------------
// Pooled GPU Geometries & Materials (shared across all 8 identical spy agents)
// Cuts ~176 duplicate GPU buffers/materials down to 22 geometries & 15 materials
// -----------------------------------------------------------------------------
const GEO = {
  leg: new THREE.BoxGeometry(0.09, 0.3, 0.1),
  shoe: new THREE.BoxGeometry(0.095, 0.055, 0.155),
  skirt: new THREE.CylinderGeometry(0.145, 0.22, 0.36, 8),
  belt: new THREE.CylinderGeometry(0.155, 0.16, 0.055, 8),
  buckle: new THREE.BoxGeometry(0.068, 0.05, 0.025),
  chest: new THREE.CylinderGeometry(0.18, 0.148, 0.28, 8),
  shoulders: new THREE.BoxGeometry(0.45, 0.092, 0.235),
  shirt: new THREE.BoxGeometry(0.095, 0.19, 0.025),
  tie: new THREE.BoxGeometry(0.028, 0.16, 0.012),
  collar: new THREE.CylinderGeometry(
    0.155,
    0.14,
    0.115,
    10,
    1,
    false,
    Math.PI * 0.25,
    Math.PI * 1.5
  ),
  sleeve: new THREE.CylinderGeometry(0.056, 0.048, 0.3, 8),
  cuff: new THREE.CylinderGeometry(0.054, 0.054, 0.045, 8),
  hand: new THREE.SphereGeometry(0.042, 8, 8),
  neck: new THREE.CylinderGeometry(0.055, 0.065, 0.08, 8),
  head: new THREE.DodecahedronGeometry(0.11, 1),
  visor: new THREE.BoxGeometry(0.155, 0.024, 0.028),
  brim: new THREE.CylinderGeometry(0.255, 0.27, 0.024, 16),
  hatband: new THREE.CylinderGeometry(0.138, 0.144, 0.044, 12),
  crown: new THREE.CylinderGeometry(0.105, 0.138, 0.12, 10),
  cyanRing: new THREE.RingGeometry(0.31, 0.37, 28),
  cyanTick: new THREE.BoxGeometry(0.09, 0.012, 0.032),
  cyanAura: new THREE.CylinderGeometry(0.28, 0.35, 0.82, 20, 1, true),
  tagRing: new THREE.RingGeometry(0.33, 0.41, 6),
  rogueRing: new THREE.RingGeometry(0.34, 0.43, 28),
  rogueBeam: new THREE.CylinderGeometry(0.25, 0.39, 1.8, 20, 1, true),
};

const MAT = {
  trousers: new THREE.MeshStandardMaterial({
    color: "#0f1522",
    roughness: 0.7,
    metalness: 0.12,
  }),
  shoe: new THREE.MeshStandardMaterial({
    color: "#070a11",
    roughness: 0.32,
    metalness: 0.35,
  }),
  skirt: new THREE.MeshStandardMaterial({
    color: "#222d44",
    roughness: 0.55,
    metalness: 0.18,
  }),
  belt: new THREE.MeshStandardMaterial({
    color: "#0b101b",
    roughness: 0.4,
    metalness: 0.35,
  }),
  buckle: new THREE.MeshStandardMaterial({
    color: "#94a3b8",
    roughness: 0.2,
    metalness: 0.9,
  }),
  chest: new THREE.MeshStandardMaterial({
    color: "#25334a",
    roughness: 0.48,
    metalness: 0.22,
  }),
  shoulders: new THREE.MeshStandardMaterial({
    color: "#2b3952",
    roughness: 0.42,
    metalness: 0.26,
  }),
  shirt: new THREE.MeshStandardMaterial({
    color: "#cbd5e1",
    roughness: 0.55,
    metalness: 0.08,
  }),
  tie: new THREE.MeshStandardMaterial({
    color: "#0f172a",
    roughness: 0.35,
    metalness: 0.3,
  }),
  collar: new THREE.MeshStandardMaterial({
    color: "#334563",
    roughness: 0.4,
    metalness: 0.26,
    side: THREE.DoubleSide,
  }),
  sleeve: new THREE.MeshStandardMaterial({
    color: "#1a2233",
    roughness: 0.6,
    metalness: 0.16,
  }),
  cuff: new THREE.MeshStandardMaterial({
    color: "#273449",
    roughness: 0.5,
    metalness: 0.24,
  }),
  head: new THREE.MeshStandardMaterial({
    color: "#2a3548",
    roughness: 0.52,
    metalness: 0.15,
  }),
  neck: new THREE.MeshStandardMaterial({
    color: "#1f2937",
    roughness: 0.65,
  }),
  visor: new THREE.MeshStandardMaterial({
    color: "#e0f2fe",
    emissive: "#7dd3fc",
    emissiveIntensity: 1.65,
    roughness: 0.12,
    metalness: 0.85,
    toneMapped: false,
  }),
  brim: new THREE.MeshStandardMaterial({
    color: "#141e30",
    roughness: 0.48,
    metalness: 0.22,
  }),
  hatband: new THREE.MeshStandardMaterial({
    color: "#64748b",
    roughness: 0.3,
    metalness: 0.55,
  }),
  crown: new THREE.MeshStandardMaterial({
    color: "#1c2940",
    roughness: 0.48,
    metalness: 0.22,
  }),
  cyanRing: new THREE.MeshStandardMaterial({
    color: "#38BDF8",
    emissive: "#38BDF8",
    emissiveIntensity: 2.1,
    side: THREE.DoubleSide,
    toneMapped: false,
  }),
  cyanTick: new THREE.MeshStandardMaterial({
    color: "#7DD3FC",
    emissive: "#38BDF8",
    emissiveIntensity: 2.4,
    toneMapped: false,
  }),
  cyanAura: new THREE.MeshBasicMaterial({
    color: "#38BDF8",
    transparent: true,
    opacity: 0.11,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }),
  tagPending: new THREE.MeshStandardMaterial({
    color: "#EF4444",
    emissive: "#EF4444",
    emissiveIntensity: 2.5,
    side: THREE.DoubleSide,
    toneMapped: false,
  }),
  tagHover: new THREE.MeshStandardMaterial({
    color: "#F59E0B",
    emissive: "#F59E0B",
    emissiveIntensity: 2.5,
    side: THREE.DoubleSide,
    toneMapped: false,
  }),
  rogueRing: new THREE.MeshStandardMaterial({
    color: "#EF4444",
    emissive: "#EF4444",
    emissiveIntensity: 2.8,
    side: THREE.DoubleSide,
    toneMapped: false,
  }),
  rogueBeam: new THREE.MeshBasicMaterial({
    color: "#EF4444",
    transparent: true,
    opacity: 0.2,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }),
};

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function shortestAngleDiff(current: number, target: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Articulated stylized low-poly Neo-Noir Spy Agent using pooled GPU geometries & materials.
 */
export const NoirAgent = memo(function NoirAgent({
  agentId,
  targetX,
  targetZ,
  overlapOffsetX = 0,
  overlapOffsetZ = 0,
  isPlayer,
  isRevealedPlayer,
  isRevealedRogue,
  isPendingTag,
  canTag,
  showIdTag,
  blockchainView,
  onClickAgent,
}: NoirAgentProps) {
  const [hovered, setHovered] = useState(false);

  const rootRef = useRef<THREE.Group>(null);
  const bodyPivotRef = useRef<THREE.Group>(null);
  const torsoRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const haloRef = useRef<THREE.Group>(null);
  const rogueRingRef = useRef<THREE.Group>(null);
  const tagRingRef = useRef<THREE.Mesh>(null);

  const animRef = useRef({
    startX: targetX + overlapOffsetX,
    startZ: targetZ + overlapOffsetZ,
    endX: targetX + overlapOffsetX,
    endZ: targetZ + overlapOffsetZ,
    curX: targetX + overlapOffsetX,
    curZ: targetZ + overlapOffsetZ,
    elapsed: MOVE_DURATION_SEC,
    moving: false,
    facingY: Math.atan2(3.5 - targetX, 3.5 - targetZ),
    targetFacingY: Math.atan2(3.5 - targetX, 3.5 - targetZ),
  });

  useEffect(() => {
    const anim = animRef.current;
    const nextX = targetX + overlapOffsetX;
    const nextZ = targetZ + overlapOffsetZ;
    const dx = nextX - anim.endX;
    const dz = nextZ - anim.endZ;

    if (Math.abs(dx) > 0.001 || Math.abs(dz) > 0.001) {
      anim.startX = anim.curX;
      anim.startZ = anim.curZ;
      anim.endX = nextX;
      anim.endZ = nextZ;
      anim.elapsed = 0;
      anim.moving = true;

      if (Math.hypot(dx, dz) > 0.35) {
        anim.targetFacingY = Math.atan2(dx, dz);
      }
    }
  }, [targetX, targetZ, overlapOffsetX, overlapOffsetZ]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = clock.getElapsedTime();
    const anim = animRef.current;
    const phase = agentId * 1.15;

    let walkWeight = 0;
    if (anim.moving) {
      anim.elapsed += dt;
      const rawT = Math.min(1, anim.elapsed / MOVE_DURATION_SEC);
      const eased = easeInOutCubic(rawT);
      anim.curX = anim.startX + (anim.endX - anim.startX) * eased;
      anim.curZ = anim.startZ + (anim.endZ - anim.startZ) * eased;
      walkWeight = Math.sin(rawT * Math.PI);

      if (rawT >= 1) {
        anim.curX = anim.endX;
        anim.curZ = anim.endZ;
        anim.moving = false;
        walkWeight = 0;
      }
    }

    if (rootRef.current) {
      rootRef.current.position.set(anim.curX, 0, anim.curZ);
    }

    const angleDelta = shortestAngleDiff(anim.facingY, anim.targetFacingY);
    anim.facingY += angleDelta * Math.min(1, dt * 12);

    const strideCycle = anim.elapsed * 18;
    const strideSwing = Math.sin(strideCycle) * walkWeight;
    const strideBob = Math.abs(Math.sin(strideCycle)) * 0.055 * walkWeight;
    const idleBreathe = Math.sin(t * 2.4 + phase) * 0.012 * (1 - walkWeight);

    if (bodyPivotRef.current) {
      bodyPivotRef.current.rotation.y = anim.facingY;
      bodyPivotRef.current.position.y = strideBob;
      bodyPivotRef.current.rotation.x = walkWeight * 0.09;
    }

    if (leftLegRef.current && rightLegRef.current) {
      leftLegRef.current.rotation.x = strideSwing * 0.58;
      rightLegRef.current.rotation.x = -strideSwing * 0.58;
    }

    if (leftArmRef.current && rightArmRef.current) {
      leftArmRef.current.rotation.x = -strideSwing * 0.45;
      rightArmRef.current.rotation.x = strideSwing * 0.45;
      const armIdle = Math.sin(t * 2.0 + phase) * 0.018;
      leftArmRef.current.rotation.z = 0.07 + armIdle;
      rightArmRef.current.rotation.z = -0.07 - armIdle;
    }

    if (torsoRef.current) {
      torsoRef.current.position.y = idleBreathe;
    }

    if (headRef.current) {
      headRef.current.position.y = 0.94 + idleBreathe * 1.15;
      headRef.current.rotation.y =
        Math.sin(t * 0.9 + phase * 1.7) * 0.22 * (1 - walkWeight);
    }

    if (haloRef.current) {
      haloRef.current.rotation.y = t * 1.15;
    }

    if (rogueRingRef.current) {
      rogueRingRef.current.rotation.y = -t * 1.5;
      const pulse = 1 + Math.sin(t * 6) * 0.06;
      rogueRingRef.current.scale.set(pulse, 1, pulse);
    }

    if (tagRingRef.current) {
      tagRingRef.current.rotation.z = -t * 2.2;
    }
  });

  const showCyanIdentity = !blockchainView && (isPlayer || isRevealedPlayer);

  const handleOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setHovered(true);
    if (canTag) {
      document.body.style.cursor = "pointer";
    }
  };

  const handleOut = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setHovered(false);
    document.body.style.cursor = "default";
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (!canTag) return;
    e.stopPropagation();
    document.body.style.cursor = "default";
    onClickAgent(agentId);
  };

  const labelColor = isRevealedRogue
    ? "#F87171"
    : showCyanIdentity
    ? "#38BDF8"
    : "#CBD5E1";

  const labelText = isRevealedRogue
    ? `#${agentId} ROGUE`
    : showCyanIdentity
    ? `#${agentId} YOU`
    : `#${agentId}`;

  return (
    <group
      ref={rootRef}
      position={[targetX + overlapOffsetX, 0, targetZ + overlapOffsetZ]}
      onPointerOver={handleOver}
      onPointerOut={handleOut}
      onClick={handleClick}
    >
      {/* Private Client-Side Identity Halo (100% hidden when blockchainView === true) */}
      {showCyanIdentity && (
        <group ref={haloRef} position={[0, 0.018, 0]}>
          <mesh
            geometry={GEO.cyanRing}
            material={MAT.cyanRing}
            rotation={[-Math.PI / 2, 0, 0]}
          />
          {CARDINAL_ANGLES.map((ang, i) => (
            <mesh
              key={i}
              geometry={GEO.cyanTick}
              material={MAT.cyanTick}
              position={[Math.cos(ang) * 0.39, 0.005, Math.sin(ang) * 0.39]}
              rotation={[0, -ang, 0]}
            />
          ))}
          <mesh
            geometry={GEO.cyanAura}
            material={MAT.cyanAura}
            position={[0, 0.42, 0]}
          />
        </group>
      )}

      {/* Hover / Pending Tag Suspect Reticle */}
      {!blockchainView && (isPendingTag || (hovered && canTag)) && (
        <mesh
          ref={tagRingRef}
          geometry={GEO.tagRing}
          material={isPendingTag ? MAT.tagPending : MAT.tagHover}
          position={[0, 0.022, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
      )}

      {/* Post-Match Revealed Rogue Seismic Crimson Beacon */}
      {isRevealedRogue && (
        <group ref={rogueRingRef} position={[0, 0.02, 0]}>
          <mesh
            geometry={GEO.rogueRing}
            material={MAT.rogueRing}
            rotation={[-Math.PI / 2, 0, 0]}
          />
          <mesh
            geometry={GEO.rogueBeam}
            material={MAT.rogueBeam}
            position={[0, 0.9, 0]}
          />
        </group>
      )}

      {/* Articulated 3D Neo-Noir Spy Character (shared GPU buffers) */}
      <group ref={bodyPivotRef} scale={1.15}>
        {/* Left Leg */}
        <group ref={leftLegRef} position={[-0.072, 0.34, 0]}>
          <mesh
            geometry={GEO.leg}
            material={MAT.trousers}
            position={[0, -0.15, 0]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={GEO.shoe}
            material={MAT.shoe}
            position={[0, -0.31, 0.03]}
            castShadow
            receiveShadow
          />
        </group>

        {/* Right Leg */}
        <group ref={rightLegRef} position={[0.072, 0.34, 0]}>
          <mesh
            geometry={GEO.leg}
            material={MAT.trousers}
            position={[0, -0.15, 0]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={GEO.shoe}
            material={MAT.shoe}
            position={[0, -0.31, 0.03]}
            castShadow
            receiveShadow
          />
        </group>

        {/* Trench Coat Torso + Arms */}
        <group ref={torsoRef}>
          <mesh
            geometry={GEO.skirt}
            material={MAT.skirt}
            position={[0, 0.43, 0]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={GEO.belt}
            material={MAT.belt}
            position={[0, 0.56, 0]}
            castShadow
          />
          <mesh
            geometry={GEO.buckle}
            material={MAT.buckle}
            position={[0, 0.56, 0.155]}
          />
          <mesh
            geometry={GEO.chest}
            material={MAT.chest}
            position={[0, 0.71, 0]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={GEO.shoulders}
            material={MAT.shoulders}
            position={[0, 0.81, 0]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={GEO.shirt}
            material={MAT.shirt}
            position={[0, 0.74, 0.145]}
          />
          <mesh
            geometry={GEO.tie}
            material={MAT.tie}
            position={[0, 0.72, 0.16]}
          />
          <mesh
            geometry={GEO.collar}
            material={MAT.collar}
            position={[0, 0.875, -0.025]}
            castShadow
          />

          {/* Left Arm */}
          <group ref={leftArmRef} position={[-0.215, 0.79, 0]}>
            <mesh
              geometry={GEO.sleeve}
              material={MAT.sleeve}
              position={[0, -0.15, 0]}
              castShadow
              receiveShadow
            />
            <mesh
              geometry={GEO.cuff}
              material={MAT.cuff}
              position={[0, -0.29, 0]}
              castShadow
            />
            <mesh
              geometry={GEO.hand}
              material={MAT.belt}
              position={[0, -0.34, 0.01]}
              castShadow
            />
          </group>

          {/* Right Arm */}
          <group ref={rightArmRef} position={[0.215, 0.79, 0]}>
            <mesh
              geometry={GEO.sleeve}
              material={MAT.sleeve}
              position={[0, -0.15, 0]}
              castShadow
              receiveShadow
            />
            <mesh
              geometry={GEO.cuff}
              material={MAT.cuff}
              position={[0, -0.29, 0]}
              castShadow
            />
            <mesh
              geometry={GEO.hand}
              material={MAT.belt}
              position={[0, -0.34, 0.01]}
              castShadow
            />
          </group>
        </group>

        {/* Sculpted Head & Classic Tilted Neo-Noir Fedora */}
        <group ref={headRef} position={[0, 0.94, 0]}>
          <mesh
            geometry={GEO.neck}
            material={MAT.neck}
            position={[0, -0.04, 0]}
          />
          <mesh
            geometry={GEO.head}
            material={MAT.head}
            position={[0, 0.045, 0]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={GEO.visor}
            material={MAT.visor}
            position={[0, 0.052, 0.098]}
          />
          <group position={[0, 0.115, 0.008]} rotation={[0.15, 0, -0.07]}>
            <mesh
              geometry={GEO.brim}
              material={MAT.brim}
              castShadow
              receiveShadow
            />
            <mesh
              geometry={GEO.hatband}
              material={MAT.hatband}
              position={[0, 0.034, 0]}
              castShadow
            />
            <mesh
              geometry={GEO.crown}
              material={MAT.crown}
              position={[0, 0.098, 0]}
              castShadow
            />
          </group>
        </group>
      </group>

      {/* Contextual Agent ID Tag (hidden by default; visible on hover, Tag mode, Inspector, or Reveal) */}
      {(hovered ||
        showIdTag ||
        isPendingTag ||
        isRevealedRogue ||
        isRevealedPlayer) && (
        <Billboard
          position={[0, 1.58, 0]}
          follow
          lockX={false}
          lockY={false}
          lockZ={false}
        >
          <Text
            fontSize={0.17}
            color={labelColor}
            anchorX="center"
            anchorY="middle"
            outlineWidth={0.024}
            outlineColor="#020617"
          >
            {labelText}
          </Text>
        </Billboard>
      )}
    </group>
  );
});
