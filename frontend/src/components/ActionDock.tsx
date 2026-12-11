"use client";

import React, { memo } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CircleDot,
  Crosshair,
  Footprints,
  Terminal,
} from "lucide-react";
import {
  ActionType,
  Direction,
  GridCoord,
  MatchState,
  TERMINALS,
  manhattanDist,
} from "@/engine/types";

interface ActionDockProps {
  matchState: MatchState;
  isProcessing: boolean;
  selectedMode: ActionType;
  onSelectMode: (mode: ActionType) => void;
  playerAgentId: number | null;
  agentPositions: GridCoord[];
  terminalHacked: boolean[];
  telemetry: string;
  errorBanner: string | null;
  onMove: (dir: Direction) => void;
  onHack: () => void;
  onSelectTagTarget: (agentId: number) => void;
}

/**
 * Single-Row Floating Neo-Noir Tactical Command Deck
 * Engineered to never wrap awkwardly, paired with a recessed FHE telemetry conduit below.
 */
export const ActionDock = memo(function ActionDock({
  matchState,
  isProcessing,
  selectedMode,
  onSelectMode,
  playerAgentId,
  agentPositions,
  terminalHacked,
  telemetry,
  errorBanner,
  onMove,
  onHack,
  onSelectTagTarget,
}: ActionDockProps) {
  const canAct =
    matchState === MatchState.ACTIVE && !isProcessing && playerAgentId !== null;

  const playerPos =
    playerAgentId !== null ? agentPositions[playerAgentId] ?? null : null;

  let adjacentTerminalIdx = -1;
  if (playerPos) {
    for (let t = 0; t < TERMINALS.length; t++) {
      if (!terminalHacked[t] && manhattanDist(playerPos, TERMINALS[t]) <= 1) {
        adjacentTerminalIdx = t;
        break;
      }
    }
  }

  const adjacentAgents: number[] = [];
  if (playerPos && playerAgentId !== null) {
    agentPositions.forEach((pos, idx) => {
      if (idx !== playerAgentId && manhattanDist(playerPos, pos) <= 1) {
        adjacentAgents.push(idx);
      }
    });
  }

  const hackReady = adjacentTerminalIdx >= 0 && canAct;

  return (
    <div className="pointer-events-none fixed bottom-5 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2 max-w-[96vw]">
      {/* Unified Single-Row Tactical Command Console */}
      <div className="pointer-events-auto hud-plate hud-chamfer hud-scan-bg px-2.5 py-2 flex items-center gap-2 whitespace-nowrap">
        {/* Primary Tactical Modes */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!canAct}
            onClick={() => onSelectMode(ActionType.MOVE)}
            className={`relative h-9 px-3 flex items-center gap-2 border font-display text-xs font-semibold tracking-[0.14em] transition-all disabled:opacity-35 ${
              selectedMode === ActionType.MOVE
                ? "bg-cyan-ice/15 border-cyan-ice/75 text-cyan-ice shadow-[inset_0_2px_0_#38BDF8]"
                : "bg-slate-900/50 border-slate-800 text-slate-300 hover:border-slate-600 hover:text-slate-100"
            }`}
          >
            <Footprints className="w-3.5 h-3.5" />
            <span>MOVE</span>
          </button>

          <button
            type="button"
            disabled={!hackReady}
            onClick={onHack}
            title={
              adjacentTerminalIdx >= 0
                ? `Breach Terminal T${adjacentTerminalIdx} [E]`
                : "Stand adjacent to an unhacked amber Data Terminal to breach"
            }
            className={`relative h-9 px-3 flex items-center gap-2 border font-display text-xs font-semibold tracking-[0.14em] transition-all disabled:opacity-35 ${
              hackReady
                ? "bg-amber-terminal/20 border-amber-terminal text-amber-terminal shadow-[0_0_18px_rgba(245,158,11,0.28),inset_0_2px_0_#F59E0B] hover:bg-amber-terminal/30"
                : "bg-slate-900/50 border-slate-800 text-slate-400"
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>
              {adjacentTerminalIdx >= 0 ? `HACK T${adjacentTerminalIdx}` : "HACK"}
            </span>
            <span
              className={`hud-keycap ${
                hackReady
                  ? "!border-amber-terminal/60 !text-amber-terminal !bg-amber-terminal/15"
                  : ""
              }`}
            >
              E
            </span>
          </button>

          <button
            type="button"
            disabled={!canAct}
            onClick={() =>
              onSelectMode(
                selectedMode === ActionType.TAG ? ActionType.MOVE : ActionType.TAG
              )
            }
            title="Select a suspect to Tag (Single irreversible attempt)"
            className={`relative h-9 px-3 flex items-center gap-2 border font-display text-xs font-semibold tracking-[0.14em] transition-all disabled:opacity-35 ${
              selectedMode === ActionType.TAG
                ? "bg-crimson-rogue/20 border-crimson-rogue text-crimson-rogue shadow-[0_0_18px_rgba(239,68,68,0.28),inset_0_2px_0_#EF4444]"
                : "bg-slate-900/50 border-slate-800 text-slate-300 hover:border-crimson-rogue/60 hover:text-crimson-rogue"
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span>TAG</span>
          </button>

          <button
            type="button"
            disabled={!canAct}
            onClick={() => onMove(Direction.STAY)}
            title="Hold Position / Blend In [Space]"
            className="h-9 px-3 flex items-center gap-1.5 border bg-slate-900/50 border-slate-800 text-slate-300 hover:border-cyan-ice/60 hover:text-cyan-ice disabled:opacity-35 font-display text-xs font-semibold tracking-[0.14em] transition-colors"
          >
            <CircleDot className="w-3.5 h-3.5" />
            <span>STAY</span>
            <span className="hud-keycap hidden sm:inline-flex">SPC</span>
          </button>
        </div>

        {/* Hairline Mechanical Divider */}
        <div className="w-px h-6 bg-slate-700/60" />

        {/* Right Wing: Inline Directional Rail OR Tag Suspect Rail */}
        {selectedMode === ActionType.TAG && canAct ? (
          <div className="flex items-center gap-1 font-mono text-[11px]">
            <span className="text-[9px] tracking-[0.14em] text-crimson-rogue/80 font-bold mr-1 hidden md:inline">
              TARGET:
            </span>
            {Array.from({ length: 8 }, (_, id) => id)
              .filter((id) => id !== playerAgentId)
              .map((id) => {
                const isAdj = adjacentAgents.includes(id);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectTagTarget(id)}
                    title={isAdj ? `Agent #${id} (adjacent)` : `Agent #${id}`}
                    className={`h-9 min-w-[34px] px-2 border font-mono text-[11px] font-bold transition-colors ${
                      isAdj
                        ? "bg-crimson-rogue/20 border-crimson-rogue text-crimson-rogue hover:bg-crimson-rogue/35"
                        : "bg-slate-900/70 border-slate-800 text-slate-300 hover:border-crimson-rogue/60 hover:text-slate-100"
                    }`}
                  >
                    #{id}
                  </button>
                );
              })}
          </div>
        ) : (
          <div className="flex items-center gap-1">
            {[
              { dir: Direction.LEFT, icon: ArrowLeft, keyLabel: "A", title: "Move Left [A]" },
              { dir: Direction.UP, icon: ArrowUp, keyLabel: "W", title: "Move Up [W]" },
              { dir: Direction.DOWN, icon: ArrowDown, keyLabel: "S", title: "Move Down [S]" },
              { dir: Direction.RIGHT, icon: ArrowRight, keyLabel: "D", title: "Move Right [D]" },
            ].map(({ dir, icon: Icon, keyLabel, title }) => (
              <button
                key={keyLabel}
                type="button"
                disabled={!canAct}
                onClick={() => onMove(dir)}
                title={title}
                className="group relative w-9 h-9 flex items-center justify-center bg-slate-900/65 border border-slate-800 text-slate-300 hover:border-cyan-ice/75 hover:bg-cyan-ice/10 hover:text-cyan-ice disabled:opacity-30 transition-all"
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="absolute bottom-0.5 right-1 font-mono text-[7px] text-slate-500 group-hover:text-cyan-ice/80 leading-none">
                  {keyLabel}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Recessed Monospace FHE Telemetry Conduit */}
      <div className="pointer-events-auto px-3.5 py-1 bg-[#050912]/80 backdrop-blur-md border border-slate-800/80 flex items-center gap-2 max-w-[90vw] shadow-[0_8px_24px_rgba(1,4,12,0.75)]">
        <span
          className={`w-1.5 h-1.5 shrink-0 ${
            errorBanner
              ? "bg-crimson-rogue"
              : isProcessing
              ? "bg-cyan-ice animate-ping"
              : "bg-emerald-signal shadow-[0_0_6px_#10B981]"
          }`}
        />
        <span
          className={`font-mono text-[10px] tracking-[0.06em] truncate ${
            errorBanner ? "text-crimson-rogue" : "text-slate-300"
          }`}
        >
          {errorBanner ? `ERROR // ${errorBanner}` : telemetry}
        </span>
      </div>
    </div>
  );
});
