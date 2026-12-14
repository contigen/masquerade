"use client";

import React from "react";
import {
  Crosshair,
  Eye,
  KeyRound,
  Play,
  RefreshCw,
  ShieldAlert,
  Terminal,
} from "lucide-react";
import {
  ActionType,
  Direction,
  GridCoord,
  MatchState,
} from "@/engine/types";
import { MasqueradeScene } from "./scene/MasqueradeScene";

export interface GameCanvas3DProps {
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
  contractReady: boolean;
  isConnected: boolean;
  isWrongNetwork: boolean;
  onMove: (dir: Direction) => void;
  onHack: () => void;
  onTag: (agentId: number) => void;
  onConfirmTag: () => void;
  onCancelTag: () => void;
  onStartOnchain: () => void;
  onStartSandbox: () => void;
  onDecryptIdentity: () => void;
  onResumePending: () => void;
}

const GameCanvas3D = React.memo(function GameCanvas3D({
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
  contractReady,
  isConnected,
  isWrongNetwork,
  onMove,
  onHack,
  onTag,
  onConfirmTag,
  onCancelTag,
  onStartOnchain,
  onStartSandbox,
  onDecryptIdentity,
  onResumePending,
}: GameCanvas3DProps) {
  const showNeedsDecrypt =
    matchState === MatchState.ACTIVE && playerAgentId === null && !isProcessing;

  const showResumePending =
    (matchState === MatchState.AWAITING_TURN_RESOLVE ||
      matchState === MatchState.AWAITING_REVEAL) &&
    !isProcessing;

  return (
    <div className="absolute inset-0 w-full h-full bg-[#04070d]">
      {/* Full-Bleed 60fps 3D Isometric Neo-Noir Rooftop Plaza */}
      <MasqueradeScene
        matchState={matchState}
        agentPositions={agentPositions}
        terminalHacked={terminalHacked}
        playerAgentId={playerAgentId}
        revealedPlayerId={revealedPlayerId}
        revealedRogueId={revealedRogueId}
        blockchainView={blockchainView}
        inspectorOpen={inspectorOpen}
        isProcessing={isProcessing}
        selectedMode={selectedMode}
        pendingTagTargetId={pendingTagTargetId}
        onMove={onMove}
        onHack={onHack}
        onTag={onTag}
      />

      {/* Inline Lethal TAG Confirmation Plate */}
      {pendingTagTargetId !== null && matchState === MatchState.ACTIVE && (
        <div className="fixed bottom-28 left-1/2 -translate-x-1/2 z-30 hud-plate hud-plate-crimson hud-chamfer-sm hud-scan-bg overflow-hidden max-w-[94vw]">
          <div className="h-[2px] w-full bg-crimson-rogue shadow-[0_0_12px_#EF4444]" />
          <div className="px-4 py-3 flex items-center gap-4 whitespace-nowrap">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 border border-crimson-rogue/60 bg-crimson-rogue/15 flex items-center justify-center text-crimson-rogue shrink-0">
                <Crosshair className="w-4 h-4" />
              </div>
              <div>
                <div className="font-display text-xs font-bold tracking-[0.18em] text-slate-50">
                  TARGET LOCK // AGENT #{pendingTagTargetId}
                </div>
                <div className="font-mono text-[10px] tracking-wider text-crimson-rogue/85">
                  SINGLE SHOT · WRONG TARGET ENDS MATCH
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onConfirmTag}
                disabled={isProcessing}
                className="h-8 px-3.5 bg-crimson-rogue text-white font-display text-xs font-bold tracking-[0.16em] hover:bg-red-500 transition-colors hud-chamfer-sm whitespace-nowrap disabled:opacity-50"
              >
                EXECUTE TAG
              </button>
              <button
                type="button"
                onClick={onCancelTag}
                className="h-8 px-3 bg-slate-900/90 border border-slate-700 text-slate-300 font-mono text-[10px] tracking-wider hover:border-slate-500 hover:text-slate-100 transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <span>ABORT</span>
                <span className="hud-keycap">ESC</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* IDLE Title & Operation Briefing Screen */}
      {matchState === MatchState.IDLE && (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(4,7,13,0.45)_0%,rgba(4,7,13,0.78)_100%)] backdrop-blur-[2px] flex items-center justify-center p-5 z-10">
          <div className="relative max-w-md w-full hud-plate hud-chamfer hud-scan-bg overflow-hidden">
            {/* Top Cyan Accent Hairline */}
            <div className="h-[2px] w-full bg-gradient-to-r from-transparent via-cyan-ice to-transparent" />

            <div className="p-6 sm:p-7 space-y-6">
              {/* Eyebrow + Dramatic Display Title */}
              <div className="text-center space-y-2.5">
                <div className="flex items-center justify-center gap-3 font-mono text-[10px] tracking-[0.26em] text-cyan-ice/90">
                  <span className="h-px w-8 bg-cyan-ice/40" />
                  <span>CONFIDENTIAL STEALTH // SEPOLIA</span>
                  <span className="h-px w-8 bg-cyan-ice/40" />
                </div>

                <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-[0.28em] text-slate-50 drop-shadow-[0_0_24px_rgba(56,189,248,0.28)] pl-[0.28em]">
                  MASQUERADE
                </h2>

                <p className="text-xs text-slate-300/90 leading-relaxed max-w-xs mx-auto">
                  Eight identical spies patrol a rain-slicked rooftop plaza.
                  Every turn is homomorphically routed via{" "}
                  <code className="font-mono text-[11px] text-cyan-ice">
                    FHE.select
                  </code>
                  .
                </p>
              </div>

              {/* 3 Architectural Tactical Spec Tiles */}
              <div className="grid grid-cols-3 gap-2">
                <div className="bg-[#050912]/80 border border-slate-800/90 p-2.5 space-y-1.5">
                  <Terminal className="w-3.5 h-3.5 text-amber-terminal" />
                  <div className="font-display text-[11px] font-bold tracking-[0.12em] text-slate-100">
                    BREACH
                  </div>
                  <div className="font-mono text-[9px] leading-snug text-slate-400">
                    Hack 2 of 4 data terminals
                  </div>
                </div>

                <div className="bg-[#050912]/80 border border-slate-800/90 p-2.5 space-y-1.5">
                  <Crosshair className="w-3.5 h-3.5 text-crimson-rogue" />
                  <div className="font-display text-[11px] font-bold tracking-[0.12em] text-slate-100">
                    DEDUCE
                  </div>
                  <div className="font-mono text-[9px] leading-snug text-slate-400">
                    Tag the hidden onchain Rogue
                  </div>
                </div>

                <div className="bg-[#050912]/80 border border-slate-800/90 p-2.5 space-y-1.5">
                  <Eye className="w-3.5 h-3.5 text-cyan-ice" />
                  <div className="font-display text-[11px] font-bold tracking-[0.12em] text-slate-100">
                    VERIFY
                  </div>
                  <div className="font-mono text-[9px] leading-snug text-slate-400">
                    Toggle Chain POV via [B]
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={onStartOnchain}
                  disabled={isProcessing}
                  className="w-full h-11 px-4 bg-cyan-ice text-[#04070d] hud-chamfer-sm font-display text-xs font-bold tracking-[0.2em] hover:bg-sky-300 transition-all flex items-center justify-center gap-2 shadow-[0_0_28px_rgba(56,189,248,0.32)] disabled:opacity-50"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>
                    {isProcessing
                      ? "SAMPLING FHE IDENTITIES..."
                      : isWrongNetwork
                      ? "SWITCH WALLET TO SEPOLIA"
                      : "ENTER PLAZA // SEPOLIA"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onStartSandbox}
                  disabled={isProcessing}
                  className="w-full h-10 px-4 bg-slate-900/75 border border-slate-700/80 text-slate-200 hud-chamfer-sm font-display text-xs font-semibold tracking-[0.18em] hover:border-amber-terminal/70 hover:text-amber-terminal transition-colors"
                >
                  PLAY LOCAL SANDBOX
                </button>

                <div className="pt-1 text-center font-mono text-[10px] tracking-wider">
                  {!contractReady ? (
                    <span className="text-amber-terminal/85">
                      SEPOLIA CONTRACT NOT CONFIGURED · SANDBOX READY
                    </span>
                  ) : !isConnected ? (
                    <span className="text-slate-400">
                      CONNECT SEPOLIA WALLET IN TOP-RIGHT FOR ONCHAIN PLAY
                    </span>
                  ) : isWrongNetwork ? (
                    <span className="text-crimson-rogue">
                      WRONG NETWORK · SWITCH TO ETHEREUM SEPOLIA
                    </span>
                  ) : (
                    <span className="text-emerald-signal/90">
                      SEPOLIA WALLET LINKED · RELAYER READY
                    </span>
                  )}
                </div>

                <p className="pt-2 border-t border-slate-800/80 text-center font-mono text-[9px] leading-relaxed text-slate-500">
                  This project is not audited, endorsed or operated by Zama. Use
                  at your own risk.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Re-Decrypt Private Identity Plate */}
      {showNeedsDecrypt && (
        <div className="absolute inset-0 bg-[#04070d]/60 backdrop-blur-sm flex items-center justify-center z-20 p-4">
          <div className="max-w-xs w-full hud-plate hud-plate-cyan hud-chamfer hud-scan-bg overflow-hidden">
            <div className="h-[2px] w-full bg-cyan-ice" />
            <div className="p-5 text-center space-y-3.5">
              <div className="w-10 h-10 mx-auto border border-cyan-ice/50 bg-cyan-ice/10 flex items-center justify-center text-cyan-ice">
                <KeyRound className="w-5 h-5" />
              </div>
              <div className="font-display text-sm font-bold tracking-[0.18em] text-slate-50">
                IDENTITY SEALED
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Sign the EIP-712 Zama permit to locally decrypt your private
                agent index via <code className="font-mono text-cyan-ice">FHE.allow</code>.
              </p>
              <button
                type="button"
                onClick={onDecryptIdentity}
                className="w-full h-10 bg-cyan-ice text-[#04070d] hud-chamfer-sm font-display text-xs font-bold tracking-[0.18em] hover:bg-sky-300 transition-colors"
              >
                DECRYPT MY AGENT ID
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pending KMS Resolution Recovery Plate */}
      {showResumePending && (
        <div className="absolute inset-0 bg-[#04070d]/60 backdrop-blur-sm flex items-center justify-center z-20 p-4">
          <div className="max-w-xs w-full hud-plate hud-chamfer hud-scan-bg border-amber-terminal/60 overflow-hidden">
            <div className="h-[2px] w-full bg-amber-terminal" />
            <div className="p-5 text-center space-y-3.5">
              <div className="w-10 h-10 mx-auto border border-amber-terminal/50 bg-amber-terminal/10 flex items-center justify-center text-amber-terminal">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div className="font-display text-sm font-bold tracking-[0.18em] text-slate-50">
                KMS PROOF PENDING
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {matchState === MatchState.AWAITING_REVEAL
                  ? "Operation ended — finalize KMS public decryption to reveal both identities."
                  : "Turn ciphertexts submitted — complete KMS signature verification onchain."}
              </p>
              <button
                type="button"
                onClick={onResumePending}
                className="w-full h-10 bg-amber-terminal text-[#04070d] hud-chamfer-sm font-display text-xs font-bold tracking-[0.16em] hover:bg-amber-400 transition-colors flex items-center justify-center gap-2"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>VERIFY ONCHAIN</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});

export default GameCanvas3D;
