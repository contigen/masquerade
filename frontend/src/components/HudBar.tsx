"use client";

import React, { memo } from "react";
import { useConnect, useDisconnect, useSwitchChain } from "wagmi";
import {
  Eye,
  EyeOff,
  Terminal,
  Volume2,
  VolumeX,
  Wallet,
  ShieldCheck,
  AlertTriangle,
  Cpu,
  Check,
} from "lucide-react";
import { MAX_TURNS, MatchState } from "@/engine/types";
import { SEPOLIA_CHAIN_ID, shortHex } from "@/lib/constants";
import type { PlayMode } from "@/hooks/useMasquerade";

interface HudBarProps {
  playMode: PlayMode;
  matchState: MatchState;
  turn: number;
  hackedCount: number;
  blockchainView: boolean;
  onToggleBlockchainView: () => void;
  inspectorOpen: boolean;
  onToggleInspector: () => void;
  audioEnabled: boolean;
  onToggleAudio: () => void;
  isConnected: boolean;
  isWrongNetwork: boolean;
  address?: string;
}

/**
 * Bespoke Neo-Noir Tactical Game HUD:
 * - Top-Left: Chamfered Mission Dossier (Title, Skewed 8-Segment Turn Bar, Terminal Node Objectives)
 * - Top-Right: Precision Blockchain View Toggle + Hardware-Joined Utility Rail
 */
export const HudBar = memo(function HudBar({
  playMode,
  matchState,
  turn,
  hackedCount,
  blockchainView,
  onToggleBlockchainView,
  inspectorOpen,
  onToggleInspector,
  audioEnabled,
  onToggleAudio,
  isConnected,
  isWrongNetwork,
  address,
}: HudBarProps) {
  const { connectors, connect, isPending: isConnecting } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain } = useSwitchChain();

  const handleWalletClick = () => {
    if (isConnected) {
      if (isWrongNetwork) {
        switchChain({ chainId: SEPOLIA_CHAIN_ID });
      } else {
        disconnect();
      }
      return;
    }
    const injectedConnector = connectors[0];
    if (injectedConnector) {
      connect({ connector: injectedConnector });
    }
  };

  const isIdle = matchState === MatchState.IDLE;

  return (
    <>
      {/* TOP-LEFT CLUSTER: Tactical Mission Dossier */}
      <section className="fixed top-5 left-5 z-20 w-[276px] hud-plate hud-chamfer hud-scan-bg overflow-hidden">
        {/* Left luminous accent rail */}
        <div
          className={`absolute left-0 top-0 bottom-0 w-[2px] ${
            blockchainView
              ? "bg-amber-terminal shadow-[0_0_12px_#F59E0B]"
              : "bg-cyan-ice shadow-[0_0_12px_#38BDF8]"
          }`}
        />

        <div className="pl-4 pr-3.5 py-3 space-y-3">
          {/* Header Row: Display Title + Network Tag */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rotate-45 bg-cyan-ice shadow-[0_0_8px_#38BDF8]" />
              <h1 className="font-display text-[15px] font-bold tracking-[0.22em] text-slate-50 leading-none">
                MASQUERADE
              </h1>
            </div>
            <span
              className={`font-mono text-[9px] font-semibold tracking-[0.14em] px-1.5 py-0.5 border ${
                playMode === "sandbox"
                  ? "text-amber-terminal/90 border-amber-terminal/35 bg-amber-terminal/10"
                  : "text-cyan-ice border-cyan-ice/35 bg-cyan-ice/10"
              }`}
            >
              {playMode === "sandbox" ? "SANDBOX" : "SEPOLIA"}
            </span>
          </div>

          {/* 8-Segment Skewed Tactical Turn Bar */}
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between font-mono text-[9px] tracking-[0.16em]">
              <span className="text-slate-400">WINDOW</span>
              <span className="text-slate-100 font-bold tabular-nums tracking-[0.1em]">
                {isIdle ? "STANDBY" : `0${turn} / 0${MAX_TURNS}`}
              </span>
            </div>

            <div className="grid grid-cols-8 gap-1 px-0.5">
              {Array.from({ length: MAX_TURNS }, (_, idx) => {
                const pip = idx + 1;
                const isPast = !isIdle && pip < turn;
                const isCurrent = !isIdle && pip === turn;
                return (
                  <div
                    key={pip}
                    className={`h-[7px] -skew-x-[18deg] transition-all duration-300 ${
                      isCurrent
                        ? "bg-cyan-ice shadow-[0_0_10px_rgba(56,189,248,0.85)]"
                        : isPast
                        ? "bg-cyan-ice/45"
                        : "bg-slate-800/80 border border-slate-700/50"
                    }`}
                  />
                );
              })}
            </div>
          </div>

          {/* Objective Strip: 2 Terminal Nodes + Concise Directive */}
          <div className="pt-2.5 border-t border-slate-800/80 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-1.5">
              {[0, 1].map((slot) => {
                const breached = hackedCount > slot;
                return (
                  <div
                    key={slot}
                    title={
                      breached
                        ? `Data Terminal ${slot + 1} Breached`
                        : `Data Terminal Objective ${slot + 1}`
                    }
                    className={`w-6 h-6 hud-chamfer-sm border flex items-center justify-center transition-all ${
                      breached
                        ? "bg-emerald-signal/20 border-emerald-signal text-emerald-signal shadow-[0_0_12px_rgba(16,185,129,0.4)]"
                        : "bg-amber-terminal/10 border-amber-terminal/45 text-amber-terminal"
                    }`}
                  >
                    {breached ? (
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                    ) : (
                      <Terminal className="w-3 h-3" />
                    )}
                  </div>
                );
              })}
            </div>

            <div className="text-right font-mono text-[9px] leading-[1.35] tracking-[0.12em]">
              <div className="text-slate-100 font-semibold">
                BREACH 2 TERMINALS
              </div>
              <div className="text-slate-400">OR TAG THE ROGUE</div>
            </div>
          </div>
        </div>
      </section>

      {/* TOP-RIGHT CLUSTER: Blockchain View Switch + Joined Hardware Utility Deck */}
      <section className="fixed top-5 right-5 z-20 flex flex-col items-end gap-1.5">
        <div className="flex items-stretch gap-2">
          {/* Prominent BLOCKCHAIN VIEW Toggle */}
          <button
            type="button"
            onClick={onToggleBlockchainView}
            title="Toggle Blockchain View [B] — proves the chain sees 8 identical agents"
            className={`group flex items-center gap-2.5 px-3.5 h-10 hud-plate hud-chamfer-sm transition-all ${
              blockchainView
                ? "hud-plate-cyan bg-cyan-ice/15 text-cyan-ice"
                : "text-slate-200 hover:border-cyan-ice/45 hover:text-cyan-ice"
            }`}
          >
            {blockchainView ? (
              <EyeOff className="w-3.5 h-3.5 shrink-0 text-cyan-ice" />
            ) : (
              <Eye className="w-3.5 h-3.5 shrink-0 text-slate-400 group-hover:text-cyan-ice transition-colors" />
            )}
            <span className="font-display text-xs font-semibold tracking-[0.16em] hidden sm:inline">
              BLOCKCHAIN VIEW
            </span>
            <span className="font-display text-xs font-semibold tracking-[0.14em] sm:hidden">
              CHAIN
            </span>
            <span className="hud-keycap hidden md:inline-flex">B</span>

            {/* Crisp Hardware Slide Indicator */}
            <span
              className={`w-7 h-3.5 p-[2px] flex items-center border transition-colors ${
                blockchainView
                  ? "bg-cyan-ice/25 border-cyan-ice/70 justify-end"
                  : "bg-slate-900 border-slate-700 justify-start"
              }`}
            >
              <span
                className={`w-2.5 h-2 transition-all ${
                  blockchainView
                    ? "bg-cyan-ice shadow-[0_0_8px_#38BDF8]"
                    : "bg-slate-500"
                }`}
              />
            </span>
          </button>

          {/* Hardware-Joined Utility Rail: Inspector | Audio | Wallet */}
          <div className="flex items-stretch h-10 hud-plate hud-chamfer-sm divide-x divide-slate-800/90 overflow-hidden">
            <button
              type="button"
              onClick={onToggleInspector}
              title="FHE Ciphertext Inspector"
              className={`px-3 flex items-center justify-center transition-colors ${
                inspectorOpen
                  ? "bg-cyan-ice/15 text-cyan-ice"
                  : "text-slate-300 hover:bg-slate-800/60 hover:text-slate-50"
              }`}
            >
              <Cpu className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={onToggleAudio}
              title={
                audioEnabled
                  ? "Mute procedural audio"
                  : "Enable procedural audio"
              }
              className={`px-3 flex items-center justify-center transition-colors ${
                audioEnabled
                  ? "text-cyan-ice/90 hover:bg-slate-800/60"
                  : "text-slate-500 hover:bg-slate-800/60 hover:text-slate-300"
              }`}
            >
              {audioEnabled ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={handleWalletClick}
              disabled={isConnecting}
              title={
                isWrongNetwork
                  ? "Switch wallet to Ethereum Sepolia"
                  : isConnected
                  ? "Disconnect wallet"
                  : "Connect Sepolia wallet"
              }
              aria-label={
                isWrongNetwork
                  ? "Switch wallet to Ethereum Sepolia"
                  : isConnected
                  ? "Disconnect wallet"
                  : "Connect Sepolia wallet"
              }
              className={`px-3.5 flex items-center gap-2 font-mono text-[11px] font-semibold tracking-wider transition-colors ${
                isWrongNetwork
                  ? "bg-crimson-rogue/15 text-crimson-rogue hover:bg-crimson-rogue/25"
                  : isConnected
                  ? "bg-emerald-signal/10 text-emerald-signal hover:bg-emerald-signal/20"
                  : "text-cyan-ice hover:bg-cyan-ice/15"
              }`}
            >
              {isWrongNetwork ? (
                <>
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>SWITCH</span>
                </>
              ) : isConnected && address ? (
                <>
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span className="tabular-nums">{shortHex(address, 5, 4)}</span>
                </>
              ) : (
                <>
                  <Wallet className="w-3.5 h-3.5" />
                  <span className="hidden md:inline font-display tracking-[0.14em] text-xs">
                    {isConnecting ? "LINKING" : "CONNECT"}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Attached Crisp Sub-Badge when Blockchain View is Active */}
        {blockchainView && (
          <div className="hud-plate hud-plate-cyan px-3 py-1 flex items-center gap-2 font-mono text-[10px] font-semibold tracking-[0.16em] text-cyan-ice">
            <span className="w-1.5 h-1.5 bg-cyan-ice animate-pulse shadow-[0_0_8px_#38BDF8]" />
            <span>ONCHAIN POV // IDENTITIES HIDDEN</span>
          </div>
        )}
      </section>
    </>
  );
});
