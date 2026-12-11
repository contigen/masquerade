"use client";

import React, { memo, useState } from "react";
import {
  Check,
  Copy,
  Cpu,
  ExternalLink,
  Lock,
  ShieldCheck,
  Unlock,
  X,
} from "lucide-react";
import { MatchState } from "@/engine/types";
import {
  CONTRACT_ADDRESS,
  addressUrl,
  isContractConfigured,
  shortHex,
  txUrl,
} from "@/lib/constants";
import type {
  CiphertextSnapshot,
  PlayMode,
  TxRecord,
} from "@/hooks/useMasquerade";

interface FheInspectorProps {
  open: boolean;
  onClose: () => void;
  playMode: PlayMode;
  matchId: bigint | null;
  matchState: MatchState;
  playerAgentId: number | null;
  revealedPlayerId: number | null;
  revealedRogueId: number | null;
  blockchainView: boolean;
  ciphertexts: CiphertextSnapshot;
  txHistory: TxRecord[];
}

const HANDLE_SHORT_LABELS = [
  "DIR[0]",
  "DIR[1]",
  "DIR[2]",
  "DIR[3]",
  "DIR[4]",
  "DIR[5]",
  "DIR[6]",
  "DIR[7]",
  "HACK_IDX",
  "TAG/CATCH",
];

export const FheInspector = memo(function FheInspector({
  open,
  onClose,
  playMode,
  matchId,
  matchState,
  playerAgentId,
  revealedPlayerId,
  revealedRogueId,
  blockchainView,
  ciphertexts,
  txHistory,
}: FheInspectorProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!open) return null;

  const isCompleted = matchState === MatchState.COMPLETED;

  const copyText = (key: string, value: string) => {
    void navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1400);
  };

  return (
    <aside className="fixed right-5 top-20 bottom-24 w-[calc(100vw-2.5rem)] max-w-[390px] hud-plate hud-chamfer hud-scan-bg z-30 flex flex-col overflow-hidden">
      {/* Top Cyan Accent Hairline */}
      <div className="h-[2px] w-full bg-gradient-to-r from-cyan-ice via-cyan-ice/50 to-transparent shrink-0" />

      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-800/90 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <Cpu className="w-4 h-4 text-cyan-ice" />
          <span className="font-display text-xs font-bold tracking-[0.2em] text-slate-100">
            FHE SURVEILLANCE TERMINAL
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-7 h-7 flex items-center justify-center border border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-600 hover:text-slate-100 transition-colors"
          aria-label="Close FHE Inspector"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Scrollable Telemetry Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 font-mono text-xs">
        {/* Session Metadata Strip */}
        <div className="grid grid-cols-2 gap-2">
          <div className="bg-[#050912]/80 border border-slate-800/90 px-3 py-2">
            <div className="text-[9px] tracking-[0.16em] text-slate-500">
              EXECUTION
            </div>
            <div
              className={`text-[11px] font-bold mt-0.5 ${
                playMode === "sandbox"
                  ? "text-amber-terminal"
                  : "text-emerald-signal"
              }`}
            >
              {playMode === "sandbox" ? "LOCAL SANDBOX" : "SEPOLIA FHEVM"}
            </div>
          </div>

          <div className="bg-[#050912]/80 border border-slate-800/90 px-3 py-2 flex items-center justify-between">
            <div>
              <div className="text-[9px] tracking-[0.16em] text-slate-500">
                MATCH ID
              </div>
              <div className="text-[11px] font-bold text-slate-100 mt-0.5 tabular-nums">
                {matchId !== null ? `#${matchId.toString()}` : "NONE"}
              </div>
            </div>
            {isContractConfigured() && (
              <a
                href={addressUrl(CONTRACT_ADDRESS)}
                target="_blank"
                rel="noreferrer"
                title="View Masquerade.sol on Sepolia Etherscan"
                className="text-cyan-ice/80 hover:text-cyan-ice transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>

        {/* Core Encrypted Identity Handles */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[9px] tracking-[0.2em] text-slate-400 font-semibold">
            <span>IDENTITY CIPHERTEXTS</span>
            <span className="text-slate-500">EUINT8</span>
          </div>

          {/* playerAgentId */}
          <div className="bg-[#050912]/85 border border-slate-800/90 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-200 font-semibold text-[11px]">
                playerAgentId
              </span>
              {blockchainView && !isCompleted ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-amber-terminal/45 bg-amber-terminal/10 text-amber-terminal text-[9px] font-bold tracking-wider">
                  <Lock className="w-2.5 h-2.5" />
                  CHAIN POV
                </span>
              ) : playerAgentId !== null || revealedPlayerId !== null ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-cyan-ice/50 bg-cyan-ice/15 text-cyan-ice text-[9px] font-bold tracking-wider">
                  <Unlock className="w-2.5 h-2.5" />
                  AGENT #{revealedPlayerId ?? playerAgentId}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-slate-700 bg-slate-900 text-slate-400 text-[9px] tracking-wider">
                  <Lock className="w-2.5 h-2.5" />
                  LOCKED
                </span>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 bg-slate-950/80 border border-slate-800/80 px-2.5 py-1.5">
              <span className="text-[10px] text-cyan-ice/80 truncate tabular-nums">
                {ciphertexts.playerHandle ?? "0x0000... (uninitialized)"}
              </span>
              {ciphertexts.playerHandle && (
                <button
                  type="button"
                  onClick={() => copyText("p", ciphertexts.playerHandle!)}
                  className="text-slate-400 hover:text-cyan-ice shrink-0"
                  title="Copy handle"
                >
                  {copiedKey === "p" ? (
                    <Check className="w-3 h-3 text-emerald-signal" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                </button>
              )}
            </div>

            <div className="text-[9px] tracking-wider text-slate-500">
              ACL: <span className="text-cyan-ice/85">FHE.allow(pId, player)</span>
            </div>
          </div>

          {/* rogueAgentId */}
          <div className="bg-[#050912]/85 border border-slate-800/90 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-200 font-semibold text-[11px]">
                rogueAgentId
              </span>
              {isCompleted && revealedRogueId !== null ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-crimson-rogue/55 bg-crimson-rogue/15 text-crimson-rogue text-[9px] font-bold tracking-wider">
                  <ShieldCheck className="w-2.5 h-2.5" />
                  AGENT #{revealedRogueId}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-crimson-rogue/40 bg-crimson-rogue/10 text-crimson-rogue text-[9px] font-bold tracking-wider">
                  <Lock className="w-2.5 h-2.5" />
                  SEALED ONCHAIN
                </span>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 bg-slate-950/80 border border-slate-800/80 px-2.5 py-1.5">
              <span className="text-[10px] text-slate-400 truncate tabular-nums">
                {ciphertexts.rogueHandle ?? "0x0000... (uninitialized)"}
              </span>
              {ciphertexts.rogueHandle && (
                <button
                  type="button"
                  onClick={() => copyText("r", ciphertexts.rogueHandle!)}
                  className="text-slate-400 hover:text-cyan-ice shrink-0"
                  title="Copy handle"
                >
                  {copiedKey === "r" ? (
                    <Check className="w-3 h-3 text-emerald-signal" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                </button>
              )}
            </div>

            <div className="text-[9px] tracking-wider text-slate-500">
              ACL:{" "}
              <span className="text-crimson-rogue/85">
                FHE.allowThis(rId) ONLY
              </span>
            </div>
          </div>
        </div>

        {/* Compact 2-Column Grid for 10 FHE.select Turn Handles */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[9px] tracking-[0.2em] text-slate-400 font-semibold">
            <span>TURN ROUTING MATRIX</span>
            <span className="text-cyan-ice/80">10 × FHE.SELECT</span>
          </div>

          {ciphertexts.pendingHandles.length === 0 ? (
            <div className="bg-[#050912]/80 border border-slate-800/90 p-3 text-[10px] text-slate-500 text-center">
              Execute a turn to capture the 10 homomorphic routing handles.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-1.5">
              {ciphertexts.pendingHandles.map((handle, idx) => (
                <div
                  key={`${idx}-${handle}`}
                  className="bg-[#050912]/85 border border-slate-800/90 px-2.5 py-1.5 flex items-center justify-between gap-1.5"
                >
                  <span className="text-[9px] font-semibold text-slate-400 shrink-0">
                    {HANDLE_SHORT_LABELS[idx] ?? `H[${idx}]`}
                  </span>
                  <span className="text-[9px] text-cyan-ice/80 truncate tabular-nums">
                    {shortHex(handle, 6, 4)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Sepolia Transaction Audit Trail */}
        <div className="space-y-2">
          <div className="text-[9px] tracking-[0.2em] text-slate-400 font-semibold">
            ONCHAIN AUDIT LOG
          </div>
          <div className="bg-[#050912]/85 border border-slate-800/90 divide-y divide-slate-800/80">
            {txHistory.length === 0 ? (
              <div className="p-3 text-[10px] text-slate-500 text-center">
                {playMode === "sandbox"
                  ? "Sandbox simulates locally. Switch to Sepolia for live Etherscan logs."
                  : "No Sepolia transactions recorded yet."}
              </div>
            ) : (
              txHistory.map((tx) => (
                <a
                  key={tx.hash}
                  href={txUrl(tx.hash)}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-slate-900/90 transition-colors"
                >
                  <span className="text-slate-200 font-semibold text-[10px]">
                    {tx.label}
                  </span>
                  <span className="text-cyan-ice text-[10px] flex items-center gap-1 tabular-nums">
                    {shortHex(tx.hash, 8, 5)}
                    <ExternalLink className="w-3 h-3" />
                  </span>
                </a>
              ))
            )}
          </div>
        </div>
      </div>
    </aside>
  );
});
