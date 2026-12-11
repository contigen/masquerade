"use client";

import React, { memo } from "react";
import { Eye, RotateCcw, ShieldCheck, Skull, Trophy } from "lucide-react";
import { Outcome } from "@/engine/types";
import { OUTCOME_META } from "@/lib/constants";

interface RevealModalProps {
  open: boolean;
  outcome: Outcome;
  revealedPlayerId: number | null;
  revealedRogueId: number | null;
  turn: number;
  hackedCount: number;
  onPlayAgain: () => void;
  onInspectBoard: () => void;
}

/** Minimalist stylized noir fedora + trench collar silhouette emblem */
function SpyEmblem({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M11 21h26l-3-2-3-8H17l-3 8-3 2Z"
        fill="currentColor"
        fillOpacity="0.9"
      />
      <rect x="16" y="23" width="16" height="2.4" rx="1" fill="currentColor" />
      <path
        d="M14 29c2.8 2.2 6.3 3.4 10 3.4S31.2 31.2 34 29l4 11H10l4-11Z"
        fill="currentColor"
        fillOpacity="0.72"
      />
    </svg>
  );
}

export const RevealModal = memo(function RevealModal({
  open,
  outcome,
  revealedPlayerId,
  revealedRogueId,
  turn,
  hackedCount,
  onPlayAgain,
  onInspectBoard,
}: RevealModalProps) {
  if (!open || outcome === Outcome.NONE) return null;

  const meta = OUTCOME_META[outcome];

  return (
    <div className="fixed inset-0 z-40 bg-[#04070d]/78 backdrop-blur-md flex items-center justify-center p-4">
      <div
        className={`w-full max-w-md hud-plate hud-chamfer hud-scan-bg overflow-hidden ${
          meta.won
            ? "border-emerald-signal/60 shadow-[0_0_60px_rgba(16,185,129,0.2)]"
            : "border-crimson-rogue/60 shadow-[0_0_60px_rgba(239,68,68,0.22)]"
        }`}
      >
        {/* Top Outcome Status Accent Bar */}
        <div
          className={`h-[3px] w-full ${
            meta.won
              ? "bg-gradient-to-r from-transparent via-emerald-signal to-transparent"
              : "bg-gradient-to-r from-transparent via-crimson-rogue to-transparent"
          }`}
        />

        <div className="p-6 space-y-5">
          {/* Declassification Header */}
          <div className="text-center space-y-2">
            <div
              className={`w-11 h-11 mx-auto border flex items-center justify-center ${
                meta.won
                  ? "bg-emerald-signal/15 border-emerald-signal/70 text-emerald-signal"
                  : "bg-crimson-rogue/15 border-crimson-rogue/70 text-crimson-rogue"
              }`}
            >
              {meta.won ? (
                <Trophy className="w-5 h-5" />
              ) : (
                <Skull className="w-5 h-5" />
              )}
            </div>

            <div className="font-mono text-[9px] tracking-[0.28em] text-slate-400">
              DOSSIER DECLASSIFIED
            </div>

            <h2
              className={`font-display text-2xl font-bold tracking-[0.18em] ${
                meta.won ? "text-emerald-signal" : "text-crimson-rogue"
              }`}
            >
              {meta.title}
            </h2>

            <p className="text-xs text-slate-300">{meta.subtitle}</p>
          </div>

          {/* Side-by-Side Cryptographic Agent Dossiers */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-cyan-ice/10 border border-cyan-ice/45 p-3.5 text-center space-y-1.5">
              <SpyEmblem className="w-9 h-9 mx-auto text-cyan-ice" />
              <div className="font-mono text-[9px] tracking-[0.2em] text-cyan-ice/80">
                OPERATIVE (YOU)
              </div>
              <div className="font-display text-lg font-bold tracking-[0.12em] text-cyan-ice">
                AGENT #{revealedPlayerId ?? "?"}
              </div>
              <div className="font-mono text-[9px] text-slate-400">
                FHE.allow(player)
              </div>
            </div>

            <div className="bg-crimson-rogue/10 border border-crimson-rogue/45 p-3.5 text-center space-y-1.5">
              <SpyEmblem className="w-9 h-9 mx-auto text-crimson-rogue" />
              <div className="font-mono text-[9px] tracking-[0.2em] text-crimson-rogue/80">
                ONCHAIN ROGUE
              </div>
              <div className="font-display text-lg font-bold tracking-[0.12em] text-crimson-rogue">
                AGENT #{revealedRogueId ?? "?"}
              </div>
              <div className="font-mono text-[9px] text-slate-400">
                Sealed Until Reveal
              </div>
            </div>
          </div>

          {/* KMS Verification Seal */}
          <div className="bg-[#050912]/85 border border-slate-800/90 px-3.5 py-2 flex items-center justify-between font-mono text-[10px]">
            <span className="flex items-center gap-1.5 text-emerald-signal">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>KMS FHE.checkSignatures</span>
            </span>
            <span className="text-slate-400 tabular-nums">
              T0{turn} · {hackedCount}/2 BREACHED
            </span>
          </div>

          {/* Primary / Secondary Actions */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onPlayAgain}
              className="flex-1 h-10 px-4 bg-cyan-ice text-[#04070d] hud-chamfer-sm font-display text-xs font-bold tracking-[0.18em] hover:bg-sky-300 transition-colors flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>NEW OPERATION</span>
            </button>

            <button
              type="button"
              onClick={onInspectBoard}
              className="h-10 px-4 bg-slate-900/80 border border-slate-700 text-slate-200 hud-chamfer-sm font-display text-xs font-semibold tracking-[0.14em] hover:border-slate-500 hover:text-white transition-colors flex items-center gap-1.5"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>PLAZA</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
});
