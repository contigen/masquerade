"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Trophy } from "lucide-react";
import { HudBar } from "@/components/HudBar";
import { ActionDock } from "@/components/ActionDock";
import { FheInspector } from "@/components/FheInspector";
import { RevealModal } from "@/components/RevealModal";
import { useMasquerade } from "@/hooks/useMasquerade";
import { soundEngine } from "@/engine/sound";
import {
  ActionType,
  Direction,
  MatchState,
  TERMINALS,
  manhattanDist,
} from "@/engine/types";

const GameCanvas3D = dynamic(() => import("@/components/GameCanvas3D"), {
  ssr: false,
  loading: () => (
    <div className="absolute inset-0 bg-[#04070d] flex items-center justify-center font-mono text-xs tracking-[0.22em] text-cyan-ice/75">
      INITIALIZING 3D NEO-NOIR PLAZA...
    </div>
  ),
});

export default function MasqueradePage() {
  const game = useMasquerade();
  const {
    executeTurn,
    startMatchOnchain,
    startSandboxMatch,
    decryptMyIdentity,
    resumePendingOnchain,
    playMode,
    matchState,
    playerAgentId,
    agentPositions,
    terminalHacked,
    isProcessing,
  } = game;

  const [blockchainView, setBlockchainView] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [selectedMode, setSelectedMode] = useState<ActionType>(ActionType.MOVE);
  const [pendingTagTargetId, setPendingTagTargetId] = useState<number | null>(
    null
  );
  const [revealModalOpen, setRevealModalOpen] = useState(false);

  // Auto-open RevealModal whenever match transitions to COMPLETED
  useEffect(() => {
    if (game.matchState === MatchState.COMPLETED) {
      setRevealModalOpen(true);
      setPendingTagTargetId(null);
      setSelectedMode(ActionType.MOVE);
    } else {
      setRevealModalOpen(false);
    }
  }, [game.matchState]);

  const toggleBlockchainView = useCallback(() => {
    soundEngine.playUiTick();
    setBlockchainView((prev) => !prev);
  }, []);

  const toggleAudio = useCallback(() => {
    const next = soundEngine.toggle();
    setAudioEnabled(next);
  }, []);

  const handleMove = useCallback(
    (dir: Direction) => {
      setPendingTagTargetId(null);
      setSelectedMode(ActionType.MOVE);
      void executeTurn(dir, ActionType.MOVE, 0);
    },
    [executeTurn]
  );

  const handleHack = useCallback(() => {
    if (playerAgentId === null) return;
    const pPos = agentPositions[playerAgentId];
    if (!pPos) return;

    const canHack = TERMINALS.some(
      (t, idx) => !terminalHacked[idx] && manhattanDist(pPos, t) <= 1
    );
    if (!canHack) return;

    setPendingTagTargetId(null);
    setSelectedMode(ActionType.MOVE);
    void executeTurn(Direction.STAY, ActionType.HACK, 0);
  }, [playerAgentId, agentPositions, terminalHacked, executeTurn]);

  const handleSelectTagTarget = useCallback((agentId: number) => {
    soundEngine.playUiTick();
    setPendingTagTargetId(agentId);
  }, []);

  const handleConfirmTag = useCallback(() => {
    if (pendingTagTargetId === null) return;
    const target = pendingTagTargetId;
    setPendingTagTargetId(null);
    setSelectedMode(ActionType.MOVE);
    void executeTurn(Direction.STAY, ActionType.TAG, target);
  }, [executeTurn, pendingTagTargetId]);

  // Keyboard shortcuts: WASD / Arrows, Space (Stay), E (Hack), B (Blockchain View), Esc
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;

      const key = e.key.toLowerCase();

      if (key === "b") {
        e.preventDefault();
        toggleBlockchainView();
        return;
      }

      if (key === "escape") {
        setPendingTagTargetId(null);
        setSelectedMode(ActionType.MOVE);
        return;
      }

      if (
        matchState !== MatchState.ACTIVE ||
        isProcessing ||
        playerAgentId === null
      ) {
        return;
      }

      if (key === "w" || e.key === "ArrowUp") {
        e.preventDefault();
        handleMove(Direction.UP);
      } else if (key === "s" || e.key === "ArrowDown") {
        e.preventDefault();
        handleMove(Direction.DOWN);
      } else if (key === "a" || e.key === "ArrowLeft") {
        e.preventDefault();
        handleMove(Direction.LEFT);
      } else if (key === "d" || e.key === "ArrowRight") {
        e.preventDefault();
        handleMove(Direction.RIGHT);
      } else if (e.code === "Space") {
        e.preventDefault();
        handleMove(Direction.STAY);
      } else if (key === "e") {
        e.preventDefault();
        handleHack();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    matchState,
    isProcessing,
    playerAgentId,
    handleMove,
    handleHack,
    toggleBlockchainView,
  ]);

  const handlePlayAgain = useCallback(() => {
    setRevealModalOpen(false);
    if (playMode === "sandbox") {
      void startSandboxMatch();
    } else {
      void startMatchOnchain();
    }
  }, [playMode, startSandboxMatch, startMatchOnchain]);

  const handleCancelTag = useCallback(() => setPendingTagTargetId(null), []);
  const handleStartOnchain = useCallback(
    () => void startMatchOnchain(),
    [startMatchOnchain]
  );
  const handleStartSandbox = useCallback(
    () => void startSandboxMatch(),
    [startSandboxMatch]
  );
  const handleDecryptIdentity = useCallback(
    () => void decryptMyIdentity(),
    [decryptMyIdentity]
  );
  const handleResumePending = useCallback(
    () => void resumePendingOnchain(),
    [resumePendingOnchain]
  );
  const handleToggleInspector = useCallback(() => {
    soundEngine.playUiTick();
    setInspectorOpen((v) => !v);
  }, []);
  const handleSelectMode = useCallback((mode: ActionType) => {
    soundEngine.playUiTick();
    setSelectedMode(mode);
    if (mode !== ActionType.TAG) setPendingTagTargetId(null);
  }, []);

  return (
    <main className="relative h-screen w-screen bg-[#04070d] text-slate-100 overflow-hidden select-none">
      {/* Full-Bleed 100vh 3D Isometric Neo-Noir Rooftop Plaza */}
      <GameCanvas3D
        matchState={game.matchState}
        agentPositions={game.agentPositions}
        terminalHacked={game.terminalHacked}
        playerAgentId={game.playerAgentId}
        revealedPlayerId={game.revealedPlayerId}
        revealedRogueId={game.revealedRogueId}
        blockchainView={blockchainView}
        inspectorOpen={inspectorOpen}
        isProcessing={game.isProcessing}
        selectedMode={selectedMode}
        pendingTagTargetId={pendingTagTargetId}
        contractReady={game.contractReady}
        isConnected={game.isConnected}
        isWrongNetwork={game.isWrongNetwork}
        onMove={handleMove}
        onHack={handleHack}
        onTag={handleSelectTagTarget}
        onConfirmTag={handleConfirmTag}
        onCancelTag={handleCancelTag}
        onStartOnchain={handleStartOnchain}
        onStartSandbox={handleStartSandbox}
        onDecryptIdentity={handleDecryptIdentity}
        onResumePending={handleResumePending}
      />

      {/* Floating Top-Left Mission Card & Top-Right Control Cluster */}
      <HudBar
        playMode={game.playMode}
        matchState={game.matchState}
        turn={game.turn}
        hackedCount={game.hackedCount}
        blockchainView={blockchainView}
        onToggleBlockchainView={toggleBlockchainView}
        inspectorOpen={inspectorOpen}
        onToggleInspector={handleToggleInspector}
        audioEnabled={audioEnabled}
        onToggleAudio={toggleAudio}
        isConnected={game.isConnected}
        isWrongNetwork={game.isWrongNetwork}
        address={game.address}
      />

      {/* Floating button to reopen Reveal Modal when inspecting completed 3D board */}
      {game.matchState === MatchState.COMPLETED && !revealModalOpen && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setRevealModalOpen(true)}
            className="h-9 px-4 hud-plate hud-plate-cyan hud-chamfer-sm text-cyan-ice font-display text-xs font-bold tracking-[0.18em] hover:bg-cyan-ice/15 transition-colors flex items-center gap-2"
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>OPEN DOSSIER REVEAL</span>
          </button>
        </div>
      )}

      {/* Floating Bottom-Center Compact Action Dock + FHE Telemetry Pill */}
      <ActionDock
        matchState={game.matchState}
        isProcessing={game.isProcessing}
        selectedMode={selectedMode}
        onSelectMode={handleSelectMode}
        playerAgentId={game.playerAgentId}
        agentPositions={game.agentPositions}
        terminalHacked={game.terminalHacked}
        telemetry={game.telemetry}
        errorBanner={game.errorBanner}
        onMove={handleMove}
        onHack={handleHack}
        onSelectTagTarget={handleSelectTagTarget}
      />

      {/* Floating Glassmorphic Right FHE Inspector Drawer */}
      <FheInspector
        open={inspectorOpen}
        onClose={() => setInspectorOpen(false)}
        playMode={game.playMode}
        matchId={game.matchId}
        matchState={game.matchState}
        playerAgentId={game.playerAgentId}
        revealedPlayerId={game.revealedPlayerId}
        revealedRogueId={game.revealedRogueId}
        blockchainView={blockchainView}
        ciphertexts={game.ciphertexts}
        txHistory={game.txHistory}
      />

      {/* End-of-Match Cryptographic Identity Reveal Modal */}
      <RevealModal
        open={revealModalOpen}
        outcome={game.outcome}
        revealedPlayerId={game.revealedPlayerId}
        revealedRogueId={game.revealedRogueId}
        turn={game.turn}
        hackedCount={game.hackedCount}
        onPlayAgain={handlePlayAgain}
        onInspectBoard={() => setRevealModalOpen(false)}
      />
    </main>
  );
}
