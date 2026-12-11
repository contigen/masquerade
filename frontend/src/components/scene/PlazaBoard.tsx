"use client";

import React, { memo, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useFrame, ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import {
  Direction,
  GRID_SIZE,
  GridCoord,
  MatchState,
  getTerminalIndexAt,
  isPillar,
  manhattanDist,
} from "@/engine/types";

interface PlazaBoardProps {
  matchState: MatchState;
  isProcessing: boolean;
  blockchainView: boolean;
  playerAgentId: number | null;
  agentPositions: GridCoord[];
  terminalHacked: boolean[];
  onMove: (dir: Direction) => void;
  onHack: () => void;
}

interface MoveTileProps {
  x: number;
  z: number;
  direction: Direction;
  isStay?: boolean;
  onSelect: () => void;
}

// Shared pooled geometries & materials (allocated once)
const TILE_GEO = new THREE.BoxGeometry(0.935, 0.07, 0.935);
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);

const DARK_SLATE_MAT = new THREE.MeshStandardMaterial({
  color: "#0d131f",
  roughness: 0.24,
  metalness: 0.18,
});
const LIGHT_SLATE_MAT = new THREE.MeshStandardMaterial({
  color: "#101827",
  roughness: 0.22,
  metalness: 0.18,
});
const WET_PUDDLE_MAT = new THREE.MeshStandardMaterial({
  color: "#0e1524",
  roughness: 0.12,
  metalness: 0.28,
});
const FOUNDATION_MAT = new THREE.MeshStandardMaterial({
  color: "#060a12",
  roughness: 0.34,
  metalness: 0.42,
});
const PLINTH_DECK_MAT = new THREE.MeshStandardMaterial({
  color: "#090f1b",
  roughness: 0.24,
  metalness: 0.34,
});
const TRIM_METAL_MAT = new THREE.MeshStandardMaterial({
  color: "#283850",
  roughness: 0.22,
  metalness: 0.85,
});

const EDGE_CYAN_MAT = new THREE.MeshStandardMaterial({
  color: "#38BDF8",
  emissive: "#38BDF8",
  emissiveIntensity: 0.9,
  toneMapped: false,
});
const EDGE_AMBER_MAT = new THREE.MeshStandardMaterial({
  color: "#F59E0B",
  emissive: "#F59E0B",
  emissiveIntensity: 0.9,
  toneMapped: false,
});

// Shared interactive move tile geometries & materials
const MOVE_PAD_GEO = new THREE.PlaneGeometry(0.9, 0.9);
const MOVE_BAR_H_GEO = new THREE.BoxGeometry(0.885, 0.014, 0.045);
const MOVE_BAR_V_GEO = new THREE.BoxGeometry(0.045, 0.014, 0.795);
const CHEVRON_WING_GEO = new THREE.BoxGeometry(0.24, 0.018, 0.055);
const CHEVRON_MAT = new THREE.MeshStandardMaterial({
  color: "#7DD3FC",
  emissive: "#38BDF8",
  emissiveIntensity: 3.0,
  toneMapped: false,
});
const MOVE_FRAME_BASE_MAT = new THREE.MeshStandardMaterial({
  color: "#38BDF8",
  emissive: "#38BDF8",
  emissiveIntensity: 1.45,
  toneMapped: false,
});
const MOVE_FRAME_STAY_MAT = new THREE.MeshStandardMaterial({
  color: "#38BDF8",
  emissive: "#38BDF8",
  emissiveIntensity: 0.85,
  toneMapped: false,
});
const MOVE_FRAME_HOVER_MAT = new THREE.MeshStandardMaterial({
  color: "#7DD3FC",
  emissive: "#38BDF8",
  emissiveIntensity: 2.8,
  toneMapped: false,
});
const MOVE_PAD_IDLE_MAT = new THREE.MeshBasicMaterial({
  color: "#38BDF8",
  transparent: true,
  opacity: 0.08,
  depthWrite: false,
});
const MOVE_PAD_STAY_MAT = new THREE.MeshBasicMaterial({
  color: "#38BDF8",
  transparent: true,
  opacity: 0.045,
  depthWrite: false,
});
const MOVE_PAD_HOVER_MAT = new THREE.MeshBasicMaterial({
  color: "#38BDF8",
  transparent: true,
  opacity: 0.24,
  depthWrite: false,
});

// Shared monument geometries & materials
const MONUMENT_T1_GEO = new THREE.BoxGeometry(1.92, 0.2, 1.92);
const MONUMENT_TRIM_GEO = new THREE.BoxGeometry(1.64, 0.015, 1.64);
const MONUMENT_T2_GEO = new THREE.BoxGeometry(1.42, 0.28, 1.42);
const MONUMENT_T3_GEO = new THREE.BoxGeometry(1.02, 0.18, 1.02);
const MONUMENT_SPIRE_GEO = new THREE.CylinderGeometry(0.24, 0.54, 2.0, 4);
const MONUMENT_APEX_GEO = new THREE.ConeGeometry(0.24, 0.26, 4);
const MONUMENT_SLIT_GEO = new THREE.BoxGeometry(0.028, 1.65, 0.025);
const UPLIGHT_BODY_GEO = new THREE.BoxGeometry(0.18, 0.08, 0.18);
const UPLIGHT_LENS_GEO = new THREE.BoxGeometry(0.1, 0.02, 0.1);
const OUTER_HOLO_RING_GEO = new THREE.TorusGeometry(0.68, 0.018, 10, 40);
const INNER_HOLO_RING_GEO = new THREE.TorusGeometry(0.52, 0.012, 8, 32);
const APEX_CRYSTAL_GEO = new THREE.OctahedronGeometry(0.09, 0);

const OBSIDIAN_1_MAT = new THREE.MeshStandardMaterial({
  color: "#0b101b",
  roughness: 0.28,
  metalness: 0.45,
});
const OBSIDIAN_2_MAT = new THREE.MeshStandardMaterial({
  color: "#101829",
  roughness: 0.25,
  metalness: 0.5,
});
const OBSIDIAN_3_MAT = new THREE.MeshStandardMaterial({
  color: "#141e33",
  roughness: 0.24,
  metalness: 0.55,
});
const SPIRE_OBSIDIAN_MAT = new THREE.MeshStandardMaterial({
  color: "#0d1424",
  roughness: 0.22,
  metalness: 0.62,
});
const APEX_MAT = new THREE.MeshStandardMaterial({
  color: "#18243b",
  roughness: 0.2,
  metalness: 0.7,
});
const UPLIGHT_BODY_MAT = new THREE.MeshStandardMaterial({
  color: "#1e293b",
  roughness: 0.35,
  metalness: 0.75,
});
const MONUMENT_CYAN_TRIM_MAT = new THREE.MeshStandardMaterial({
  color: "#38BDF8",
  emissive: "#38BDF8",
  emissiveIntensity: 0.65,
  toneMapped: false,
});
const MONUMENT_SLIT_MAT = new THREE.MeshStandardMaterial({
  color: "#38BDF8",
  emissive: "#38BDF8",
  emissiveIntensity: 1.6,
  toneMapped: false,
});
const MONUMENT_UPLIGHT_MAT = new THREE.MeshStandardMaterial({
  color: "#38BDF8",
  emissive: "#38BDF8",
  emissiveIntensity: 2.0,
  toneMapped: false,
});
const OUTER_RING_MAT = new THREE.MeshStandardMaterial({
  color: "#38BDF8",
  emissive: "#38BDF8",
  emissiveIntensity: 1.9,
  transparent: true,
  opacity: 0.85,
  toneMapped: false,
});
const INNER_RING_MAT = new THREE.MeshStandardMaterial({
  color: "#7DD3FC",
  emissive: "#38BDF8",
  emissiveIntensity: 1.5,
  transparent: true,
  opacity: 0.55,
  toneMapped: false,
});
const CRYSTAL_MAT = new THREE.MeshStandardMaterial({
  color: "#38BDF8",
  emissive: "#38BDF8",
  emissiveIntensity: 2.2,
  toneMapped: false,
});

const UPLIGHT_OFFSETS: readonly [number, number][] = [
  [-0.78, -0.78],
  [0.78, -0.78],
  [-0.78, 0.78],
  [0.78, 0.78],
];

const SLIT_ROTATIONS = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2];

const InteractiveMoveTile = memo(function InteractiveMoveTile({
  x,
  z,
  direction,
  isStay = false,
  onSelect,
}: MoveTileProps) {
  const [hovered, setHovered] = useState(false);
  const groupRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (!groupRef.current) return;
    const t = clock.getElapsedTime();
    const targetY = hovered
      ? 0.042
      : 0.018 + Math.sin(t * 3.5 + x + z) * 0.005;
    groupRef.current.position.y = THREE.MathUtils.lerp(
      groupRef.current.position.y,
      targetY,
      0.18
    );
  });

  const handleOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setHovered(true);
    document.body.style.cursor = "pointer";
  };

  const handleOut = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setHovered(false);
    document.body.style.cursor = "default";
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    document.body.style.cursor = "default";
    onSelect();
  };

  const half = 0.42;
  let chevronRotY = 0;
  if (direction === Direction.UP) chevronRotY = Math.PI;
  else if (direction === Direction.DOWN) chevronRotY = 0;
  else if (direction === Direction.LEFT) chevronRotY = -Math.PI / 2;
  else if (direction === Direction.RIGHT) chevronRotY = Math.PI / 2;

  const frameMat = hovered
    ? MOVE_FRAME_HOVER_MAT
    : isStay
    ? MOVE_FRAME_STAY_MAT
    : MOVE_FRAME_BASE_MAT;

  const padMat = hovered
    ? MOVE_PAD_HOVER_MAT
    : isStay
    ? MOVE_PAD_STAY_MAT
    : MOVE_PAD_IDLE_MAT;

  return (
    <group ref={groupRef} position={[x, 0.018, z]}>
      <mesh
        geometry={MOVE_PAD_GEO}
        material={padMat}
        rotation={[-Math.PI / 2, 0, 0]}
        onPointerOver={handleOver}
        onPointerOut={handleOut}
        onClick={handleClick}
      />

      {hovered && !isStay && (
        <group position={[0, 0.022, 0]} rotation={[0, chevronRotY, 0]}>
          <mesh
            geometry={CHEVRON_WING_GEO}
            material={CHEVRON_MAT}
            position={[-0.085, 0, -0.02]}
            rotation={[0, Math.PI / 4, 0]}
          />
          <mesh
            geometry={CHEVRON_WING_GEO}
            material={CHEVRON_MAT}
            position={[0.085, 0, -0.02]}
            rotation={[0, -Math.PI / 4, 0]}
          />
        </group>
      )}

      <mesh
        geometry={MOVE_BAR_H_GEO}
        material={frameMat}
        position={[0, 0.006, -half]}
      />
      <mesh
        geometry={MOVE_BAR_H_GEO}
        material={frameMat}
        position={[0, 0.006, half]}
      />
      <mesh
        geometry={MOVE_BAR_V_GEO}
        material={frameMat}
        position={[-half, 0.006, 0]}
      />
      <mesh
        geometry={MOVE_BAR_V_GEO}
        material={frameMat}
        position={[half, 0.006, 0]}
      />
    </group>
  );
});

const CentralMonument = memo(function CentralMonument() {
  const outerRingRef = useRef<THREE.Mesh>(null);
  const innerRingRef = useRef<THREE.Mesh>(null);
  const beaconRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const bob = 2.15 + Math.sin(t * 1.4) * 0.06;
    if (outerRingRef.current) {
      outerRingRef.current.rotation.y = t * 0.45;
      outerRingRef.current.rotation.x = Math.PI / 2 + Math.sin(t * 0.8) * 0.14;
      outerRingRef.current.position.y = bob;
    }
    if (innerRingRef.current) {
      innerRingRef.current.rotation.y = -t * 0.75;
      innerRingRef.current.rotation.z = Math.cos(t * 0.9) * 0.18;
      innerRingRef.current.position.y = bob;
    }
    if (beaconRef.current) {
      beaconRef.current.rotation.y = t * 0.9;
      beaconRef.current.position.y = 2.92 + Math.sin(t * 2.1) * 0.04;
    }
  });

  return (
    <group position={[3.5, 0, 3.5]}>
      <mesh
        geometry={MONUMENT_T1_GEO}
        material={OBSIDIAN_1_MAT}
        position={[0, 0.1, 0]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={MONUMENT_TRIM_GEO}
        material={MONUMENT_CYAN_TRIM_MAT}
        position={[0, 0.205, 0]}
      />
      <mesh
        geometry={MONUMENT_T2_GEO}
        material={OBSIDIAN_2_MAT}
        position={[0, 0.34, 0]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={MONUMENT_T3_GEO}
        material={OBSIDIAN_3_MAT}
        position={[0, 0.56, 0]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={MONUMENT_SPIRE_GEO}
        material={SPIRE_OBSIDIAN_MAT}
        position={[0, 1.62, 0]}
        rotation={[0, Math.PI / 4, 0]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={MONUMENT_APEX_GEO}
        material={APEX_MAT}
        position={[0, 2.74, 0]}
        rotation={[0, Math.PI / 4, 0]}
        castShadow
      />

      {SLIT_ROTATIONS.map((rot, idx) => (
        <group key={idx} rotation={[0, rot, 0]}>
          <mesh
            geometry={MONUMENT_SLIT_GEO}
            material={MONUMENT_SLIT_MAT}
            position={[0, 1.6, 0.28]}
            rotation={[-0.105, 0, 0]}
          />
        </group>
      ))}

      {UPLIGHT_OFFSETS.map(([ux, uz], idx) => (
        <group key={idx} position={[ux, 0.21, uz]}>
          <mesh
            geometry={UPLIGHT_BODY_GEO}
            material={UPLIGHT_BODY_MAT}
            castShadow
          />
          <mesh
            geometry={UPLIGHT_LENS_GEO}
            material={MONUMENT_UPLIGHT_MAT}
            position={[0, 0.045, 0]}
          />
        </group>
      ))}

      <mesh
        ref={outerRingRef}
        geometry={OUTER_HOLO_RING_GEO}
        material={OUTER_RING_MAT}
        position={[0, 2.15, 0]}
      />
      <mesh
        ref={innerRingRef}
        geometry={INNER_HOLO_RING_GEO}
        material={INNER_RING_MAT}
        position={[0, 2.15, 0]}
      />
      <mesh
        ref={beaconRef}
        geometry={APEX_CRYSTAL_GEO}
        material={CRYSTAL_MAT}
        position={[0, 2.92, 0]}
      />

      <pointLight
        position={[0, 2.1, 0]}
        color="#38BDF8"
        intensity={2.4}
        distance={6}
        decay={2}
      />
    </group>
  );
});

const InstancedCourtyardFloor = memo(function InstancedCourtyardFloor() {
  const { darkTiles, lightTiles, puddleTiles, trims } = useMemo(() => {
    const dark: [number, number][] = [];
    const light: [number, number][] = [];
    const puddle: [number, number][] = [];

    for (let z = 0; z < GRID_SIZE; z++) {
      for (let x = 0; x < GRID_SIZE; x++) {
        if ((x * 7 + z * 13) % 5 === 0) {
          puddle.push([x, z]);
        } else if ((x + z) % 2 === 0) {
          dark.push([x, z]);
        } else {
          light.push([x, z]);
        }
      }
    }

    const trimSpecs: {
      pos: [number, number, number];
      scale: [number, number, number];
    }[] = [
      { pos: [3.5, 0.002, 3.5], scale: [8.06, 0.006, 0.035] },
      { pos: [3.5, 0.002, 3.5], scale: [0.035, 0.006, 8.06] },
      { pos: [3.5, 0.002, -0.54], scale: [8.12, 0.008, 0.045] },
      { pos: [3.5, 0.002, 7.54], scale: [8.12, 0.008, 0.045] },
      { pos: [-0.54, 0.002, 3.5], scale: [0.045, 0.008, 8.12] },
      { pos: [7.54, 0.002, 3.5], scale: [0.045, 0.008, 8.12] },
    ];

    return {
      darkTiles: dark,
      lightTiles: light,
      puddleTiles: puddle,
      trims: trimSpecs,
    };
  }, []);

  const darkRef = useRef<THREE.InstancedMesh>(null);
  const lightRef = useRef<THREE.InstancedMesh>(null);
  const puddleRef = useRef<THREE.InstancedMesh>(null);
  const trimRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();

    const fillTiles = (
      mesh: THREE.InstancedMesh | null,
      coords: [number, number][]
    ) => {
      if (!mesh) return;
      coords.forEach(([x, z], i) => {
        dummy.position.set(x, -0.035, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    };

    fillTiles(darkRef.current, darkTiles);
    fillTiles(lightRef.current, lightTiles);
    fillTiles(puddleRef.current, puddleTiles);

    if (trimRef.current) {
      trims.forEach((tr, i) => {
        dummy.position.set(...tr.pos);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(...tr.scale);
        dummy.updateMatrix();
        trimRef.current!.setMatrixAt(i, dummy.matrix);
      });
      trimRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [darkTiles, lightTiles, puddleTiles, trims]);

  return (
    <group>
      {/* 64 wet-stone tiles batched into 3 shadow-receiving InstancedMeshes */}
      <instancedMesh
        ref={darkRef}
        args={[TILE_GEO, DARK_SLATE_MAT, darkTiles.length]}
        receiveShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={lightRef}
        args={[TILE_GEO, LIGHT_SLATE_MAT, lightTiles.length]}
        receiveShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={puddleRef}
        args={[TILE_GEO, WET_PUDDLE_MAT, puddleTiles.length]}
        receiveShadow
        frustumCulled={false}
      />
      {/* 6 inlaid metallic architectural trim strips in 1 InstancedMesh */}
      <instancedMesh
        ref={trimRef}
        args={[UNIT_BOX, TRIM_METAL_MAT, trims.length]}
        frustumCulled={false}
      />
    </group>
  );
});

export const PlazaBoard = memo(function PlazaBoard({
  matchState,
  isProcessing,
  blockchainView,
  playerAgentId,
  agentPositions,
  terminalHacked,
  onMove,
  onHack,
}: PlazaBoardProps) {
  const canInteract =
    !blockchainView &&
    matchState === MatchState.ACTIVE &&
    !isProcessing &&
    playerAgentId !== null;

  const playerPos =
    playerAgentId !== null ? agentPositions[playerAgentId] ?? null : null;

  const interactiveMoves = useMemo(() => {
    if (!canInteract || !playerPos) return [];
    const candidates: {
      x: number;
      z: number;
      dir: Direction;
      isStay?: boolean;
      isHackTerminal?: boolean;
    }[] = [
      { x: playerPos.x, z: playerPos.y - 1, dir: Direction.UP },
      { x: playerPos.x, z: playerPos.y + 1, dir: Direction.DOWN },
      { x: playerPos.x - 1, z: playerPos.y, dir: Direction.LEFT },
      { x: playerPos.x + 1, z: playerPos.y, dir: Direction.RIGHT },
      { x: playerPos.x, z: playerPos.y, dir: Direction.STAY, isStay: true },
    ];

    return candidates.filter((c) => {
      if (c.x < 0 || c.x >= GRID_SIZE || c.z < 0 || c.z >= GRID_SIZE) {
        return false;
      }
      if (isPillar(c.x, c.z)) return false;
      const termIdx = getTerminalIndexAt(c.x, c.z);
      if (termIdx >= 0 && !terminalHacked[termIdx]) {
        c.isHackTerminal = true;
      }
      const hasOtherAgent = agentPositions.some(
        (pos, idx) =>
          idx !== playerAgentId &&
          pos.x === c.x &&
          pos.y === c.z &&
          manhattanDist(playerPos, pos) === 1
      );
      return !hasOtherAgent;
    });
  }, [canInteract, playerPos, terminalHacked, agentPositions, playerAgentId]);

  const edgeMat = blockchainView ? EDGE_AMBER_MAT : EDGE_CYAN_MAT;

  return (
    <group>
      {/* Stepped dark obsidian foundation slab */}
      <mesh
        geometry={UNIT_BOX}
        material={FOUNDATION_MAT}
        position={[3.5, -0.36, 3.5]}
        scale={[8.9, 0.62, 8.9]}
        receiveShadow
      />

      {/* Upper chamfered stone plinth deck */}
      <mesh
        geometry={UNIT_BOX}
        material={PLINTH_DECK_MAT}
        position={[3.5, -0.06, 3.5]}
        scale={[8.42, 0.08, 8.42]}
        receiveShadow
      />

      {/* Recessed glowing edge trim around the courtyard perimeter */}
      <mesh
        geometry={UNIT_BOX}
        material={edgeMat}
        position={[3.5, -0.025, -0.64]}
        scale={[8.34, 0.02, 0.03]}
      />
      <mesh
        geometry={UNIT_BOX}
        material={edgeMat}
        position={[3.5, -0.025, 7.64]}
        scale={[8.34, 0.02, 0.03]}
      />
      <mesh
        geometry={UNIT_BOX}
        material={edgeMat}
        position={[-0.64, -0.025, 3.5]}
        scale={[0.03, 0.02, 8.34]}
      />
      <mesh
        geometry={UNIT_BOX}
        material={edgeMat}
        position={[7.64, -0.025, 3.5]}
        scale={[0.03, 0.02, 8.34]}
      />

      {/* Instanced 8x8 Wet-Stone Courtyard Floor & Inlaid Metallic Trim */}
      <InstancedCourtyardFloor />

      {/* Central Neo-Noir Obelisk Monument */}
      <CentralMonument />

      {/* Interactive Glowing Move Tiles */}
      {interactiveMoves.map((m) => (
        <InteractiveMoveTile
          key={`move-${m.x}-${m.z}`}
          x={m.x}
          z={m.z}
          direction={m.dir}
          isStay={m.isStay}
          onSelect={() => {
            if (m.isHackTerminal) {
              onHack();
            } else {
              onMove(m.dir);
            }
          }}
        />
      ))}
    </group>
  );
});
