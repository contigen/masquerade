"use client";

import React, { memo, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrthographicCamera } from "@react-three/drei";
import { EffectComposer, Bloom, Vignette } from "@react-three/postprocessing";
import * as THREE from "three";
import {
  AGENT_COUNT,
  ActionType,
  Direction,
  GridCoord,
  MatchState,
  TERMINALS,
  manhattanDist,
} from "@/engine/types";
import { soundEngine } from "@/engine/sound";
import { PlazaBoard } from "./PlazaBoard";
import { DataTerminal } from "./DataTerminal";
import { NoirAgent } from "./NoirAgent";
import { Atmosphere } from "./Atmosphere";
import { CityBackdrop } from "./CityBackdrop";

export interface MasqueradeSceneProps {
  matchState: MatchState;
  agentPositions: GridCoord[];
  terminalHacked: boolean[];
  playerAgentId: number | null;
  revealedPlayerId: number | null;
  revealedRogueId: number | null;
  blockchainView: boolean;
  inspectorOpen: boolean;
  isProcessing: boolean;
  selectedMode: ActionType;
  pendingTagTargetId: number | null;
  onMove: (dir: Direction) => void;
  onHack: () => void;
  onTag: (agentId: number) => void;
}

const CYAN_COLOR = new THREE.Color("#38BDF8");
const CRIMSON_COLOR = new THREE.Color("#EF4444");

/**
 * Single persistent dynamic identity/reveal point light.
 * Stays mounted permanently so toggling Blockchain View or reaching Reveal
 * never changes the scene light count (preventing Three.js shader recompiles).
 */
const IdentityBeaconLight = memo(function IdentityBeaconLight({
  matchState,
  blockchainView,
  playerPos,
  roguePos,
}: {
  matchState: MatchState;
  blockchainView: boolean;
  playerPos: GridCoord | null;
  roguePos: GridCoord | null;
}) {
  const lightRef = useRef<THREE.PointLight>(null);

  useFrame((_, delta) => {
    const light = lightRef.current;
    if (!light) return;
    const dt = Math.min(delta, 0.05);

    const isReveal = matchState === MatchState.COMPLETED && roguePos !== null;
    const showPlayer = !blockchainView && playerPos !== null;

    if (isReveal && roguePos) {
      light.position.x = THREE.MathUtils.lerp(light.position.x, roguePos.x, dt * 8);
      light.position.y = THREE.MathUtils.lerp(light.position.y, 0.85, dt * 8);
      light.position.z = THREE.MathUtils.lerp(light.position.z, roguePos.y, dt * 8);
      light.color.lerp(CRIMSON_COLOR, dt * 10);
      light.intensity = THREE.MathUtils.lerp(light.intensity, 3.0, dt * 8);
      light.distance = 4.4;
    } else if (showPlayer && playerPos) {
      light.position.x = THREE.MathUtils.lerp(light.position.x, playerPos.x, dt * 10);
      light.position.y = THREE.MathUtils.lerp(light.position.y, 0.45, dt * 10);
      light.position.z = THREE.MathUtils.lerp(light.position.z, playerPos.y, dt * 10);
      light.color.lerp(CYAN_COLOR, dt * 10);
      light.intensity = THREE.MathUtils.lerp(light.intensity, 1.35, dt * 10);
      light.distance = 2.8;
    } else {
      light.intensity = THREE.MathUtils.lerp(light.intensity, 0, dt * 12);
    }
  });

  return (
    <pointLight
      ref={lightRef}
      position={[3.5, 0.5, 3.5]}
      color="#38BDF8"
      intensity={0}
      distance={3.0}
      decay={2}
    />
  );
});

/**
 * Isometric Orthographic Camera Rig with dirty-checked projection updates,
 * smooth mouse parallax (±0.4), and reveal zoom-in.
 */
const CameraRig = memo(function CameraRig({
  matchState,
  agentPositions,
  revealedPlayerId,
  revealedRogueId,
}: {
  matchState: MatchState;
  agentPositions: GridCoord[];
  revealedPlayerId: number | null;
  revealedRogueId: number | null;
}) {
  const camRef = useRef<THREE.OrthographicCamera>(null);
  const { size, pointer } = useThree();
  const targetLookAt = useRef(new THREE.Vector3(3.5, 0.2, 3.5));

  useFrame((_, delta) => {
    const cam = camRef.current;
    if (!cam) return;
    const dt = Math.min(delta, 0.05);

    const minDim = Math.min(size.width * 0.72, size.height * 0.92);
    const responsiveZoom = THREE.MathUtils.clamp(minDim / 10.4, 48, 92);

    const isReveal = matchState === MatchState.COMPLETED;
    const desiredZoom = isReveal ? responsiveZoom * 1.15 : responsiveZoom;

    // Only dirty & recompute projection matrix when zoom actually changes
    if (Math.abs(cam.zoom - desiredZoom) > 0.002) {
      cam.zoom = THREE.MathUtils.lerp(cam.zoom, desiredZoom, dt * 3.5);
      cam.updateProjectionMatrix();
    }

    const parallaxX = THREE.MathUtils.clamp(pointer.x * 0.4, -0.4, 0.4);
    const parallaxY = THREE.MathUtils.clamp(pointer.y * 0.35, -0.35, 0.35);

    let focusX = 3.5;
    let focusZ = 3.5;
    if (isReveal && revealedRogueId !== null) {
      const rPos = agentPositions[revealedRogueId];
      const pPos =
        revealedPlayerId !== null ? agentPositions[revealedPlayerId] : null;
      if (rPos && pPos) {
        focusX = THREE.MathUtils.lerp(3.5, (rPos.x + pPos.x) / 2, 0.45);
        focusZ = THREE.MathUtils.lerp(3.5, (rPos.y + pPos.y) / 2, 0.45);
      } else if (rPos) {
        focusX = THREE.MathUtils.lerp(3.5, rPos.x, 0.45);
        focusZ = THREE.MathUtils.lerp(3.5, rPos.y, 0.45);
      }
    }

    const desiredPosX = focusX + 10.5 + parallaxX;
    const desiredPosY = 14.0 + parallaxY;
    const desiredPosZ = focusZ + 10.5 - parallaxX * 0.5;

    cam.position.x = THREE.MathUtils.lerp(cam.position.x, desiredPosX, dt * 4);
    cam.position.y = THREE.MathUtils.lerp(cam.position.y, desiredPosY, dt * 4);
    cam.position.z = THREE.MathUtils.lerp(cam.position.z, desiredPosZ, dt * 4);

    targetLookAt.current.x = THREE.MathUtils.lerp(
      targetLookAt.current.x,
      focusX,
      dt * 4
    );
    targetLookAt.current.z = THREE.MathUtils.lerp(
      targetLookAt.current.z,
      focusZ,
      dt * 4
    );
    cam.lookAt(targetLookAt.current);
  });

  return (
    <OrthographicCamera
      ref={camRef}
      makeDefault
      position={[14, 14, 14]}
      zoom={58}
      near={0.1}
      far={100}
    />
  );
});

export const MasqueradeScene = memo(function MasqueradeScene({
  matchState,
  agentPositions,
  terminalHacked,
  playerAgentId,
  revealedPlayerId,
  revealedRogueId,
  blockchainView,
  inspectorOpen,
  isProcessing,
  selectedMode,
  pendingTagTargetId,
  onMove,
  onHack,
  onTag,
}: MasqueradeSceneProps) {
  const prevPositionsKeyRef = useRef<string>("");
  useEffect(() => {
    const key = agentPositions.map((p) => `${p.x},${p.y}`).join("|");
    if (prevPositionsKeyRef.current && prevPositionsKeyRef.current !== key) {
      soundEngine.playStep();
    }
    prevPositionsKeyRef.current = key;
  }, [agentPositions]);

  const overlapOffsets = useMemo(() => {
    const groups = new Map<string, number[]>();
    agentPositions.forEach((pos, idx) => {
      const k = `${pos.x},${pos.y}`;
      const list = groups.get(k) ?? [];
      list.push(idx);
      groups.set(k, list);
    });

    const offsets: { x: number; z: number }[] = Array.from(
      { length: AGENT_COUNT },
      () => ({ x: 0, z: 0 })
    );

    groups.forEach((ids) => {
      if (ids.length <= 1) return;
      ids.forEach((id, i) => {
        const angle = (i / ids.length) * Math.PI * 2 + Math.PI / 4;
        offsets[id] = {
          x: Math.cos(angle) * 0.2,
          z: Math.sin(angle) * 0.2,
        };
      });
    });
    return offsets;
  }, [agentPositions]);

  const playerPos =
    playerAgentId !== null ? agentPositions[playerAgentId] ?? null : null;
  const roguePos =
    revealedRogueId !== null ? agentPositions[revealedRogueId] ?? null : null;

  const canAct =
    matchState === MatchState.ACTIVE && !isProcessing && playerAgentId !== null;

  const sweeping =
    isProcessing ||
    matchState === MatchState.AWAITING_TURN_RESOLVE ||
    matchState === MatchState.AWAITING_REVEAL;

  return (
    <Canvas
      frameloop={isProcessing ? "demand" : "always"}
      shadows="percentage"
      dpr={[1, 1.5]}
      gl={{
        antialias: true,
        powerPreference: "high-performance",
        stencil: false,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.05,
      }}
      className="w-full h-full block"
    >
      {/* Midnight Obsidian Background & Exponential Fog */}
      <color attach="background" args={["#04070d"]} />
      <fogExp2 attach="fog" args={["#04070d", 0.028]} />

      {/* Isometric Orthographic Camera + Mouse Parallax + Reveal Zoom */}
      <CameraRig
        matchState={matchState}
        agentPositions={agentPositions}
        revealedPlayerId={revealedPlayerId}
        revealedRogueId={revealedRogueId}
      />

      {/* Moody High-Contrast Lighting with tightly fitted 1024x1024 shadow frustum */}
      <hemisphereLight args={["#1e3a5f", "#03050a", 0.32]} />

      <directionalLight
        position={[11, 18, 8]}
        intensity={1.18}
        color="#b9d6ff"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={4}
        shadow-camera-far={40}
        shadow-camera-left={-7.2}
        shadow-camera-right={7.2}
        shadow-camera-top={7.2}
        shadow-camera-bottom={-7.2}
        shadow-bias={-0.0005}
      />

      {/* Cool cyan rim fill light to sculpt fedoras & trench coat shoulders */}
      <directionalLight
        position={[-9, 10, -8]}
        intensity={0.78}
        color="#38BDF8"
      />

      {/* Persistent Player/Rogue Accent Point Light (zero shader recompilations) */}
      <IdentityBeaconLight
        matchState={matchState}
        blockchainView={blockchainView}
        playerPos={playerPos}
        roguePos={roguePos}
      />

      {/* Instanced Surrounding Neo-Noir Cityscape & 4 Corner Plaza Streetlamps */}
      <CityBackdrop />

      {/* Instanced 8x8 Wet-Stone Courtyard, Interactive Move Tiles, & Central Obelisk */}
      <PlazaBoard
        matchState={matchState}
        isProcessing={isProcessing}
        blockchainView={blockchainView}
        playerAgentId={playerAgentId}
        agentPositions={agentPositions}
        terminalHacked={terminalHacked}
        onMove={onMove}
        onHack={onHack}
      />

      {/* 4 Holographic Data Terminal Kiosks with Pooled Geometries */}
      {TERMINALS.map((coord, idx) => {
        const adjacent =
          playerPos !== null && manhattanDist(playerPos, coord) <= 1;
        return (
          <DataTerminal
            key={idx}
            index={idx}
            x={coord.x}
            z={coord.y}
            hacked={Boolean(terminalHacked[idx])}
            canHack={canAct && !blockchainView && adjacent}
            onHack={onHack}
          />
        );
      })}

      {/* 8 Articulated 3D Neo-Noir Spy Agents with Shared GPU Buffers */}
      {agentPositions.map((pos, id) => {
        const isPlayer = playerAgentId === id;
        const isAdjacentToPlayer =
          playerPos !== null && manhattanDist(playerPos, pos) <= 1;
        const canTagThisAgent =
          canAct &&
          !blockchainView &&
          !isPlayer &&
          (selectedMode === ActionType.TAG || isAdjacentToPlayer);

        return (
          <NoirAgent
            key={id}
            agentId={id}
            targetX={pos.x}
            targetZ={pos.y}
            overlapOffsetX={overlapOffsets[id]?.x ?? 0}
            overlapOffsetZ={overlapOffsets[id]?.z ?? 0}
            isPlayer={isPlayer}
            isRevealedPlayer={
              matchState === MatchState.COMPLETED && revealedPlayerId === id
            }
            isRevealedRogue={
              matchState === MatchState.COMPLETED && revealedRogueId === id
            }
            isPendingTag={pendingTagTargetId === id}
            canTag={canTagThisAgent}
            showIdTag={inspectorOpen || selectedMode === ActionType.TAG}
            blockchainView={blockchainView}
            onClickAgent={onTag}
          />
        );
      })}

      {/* 180-Streak 3D Falling Rain + Persistent Cyan FHE Laser Sweep */}
      <Atmosphere sweeping={sweeping} />

      {/* Optimized Post-Processing: 2x MSAA + 4-level Mipmap Bloom + Vignette */}
      <EffectComposer multisampling={2}>
        <Bloom
          mipmapBlur
          levels={4}
          luminanceThreshold={0.85}
          intensity={0.7}
        />
        <Vignette eskil={false} offset={0.2} darkness={0.65} />
      </EffectComposer>
    </Canvas>
  );
});
