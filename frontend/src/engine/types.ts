export const GRID_SIZE = 8;
export const MAX_TURNS = 8;
export const AGENT_COUNT = 8;

export enum MatchState {
  IDLE = 0,
  ACTIVE = 1,
  AWAITING_TURN_RESOLVE = 2,
  AWAITING_REVEAL = 3,
  COMPLETED = 4,
}

export enum Outcome {
  NONE = 0,
  PLAYER_HACK_WIN = 1,
  PLAYER_TAG_WIN = 2,
  ROGUE_CAUGHT = 3,
  WRONG_TAG = 4,
  TIMEOUT = 5,
}

export enum Direction {
  STAY = 0,
  UP = 1,
  DOWN = 2,
  LEFT = 3,
  RIGHT = 4,
}

export enum ActionType {
  MOVE = 0,
  HACK = 1,
  TAG = 2,
}

export interface GridCoord {
  x: number;
  y: number;
}

export const TERMINALS: readonly GridCoord[] = [
  { x: 1, y: 1 },
  { x: 6, y: 1 },
  { x: 1, y: 6 },
  { x: 6, y: 6 },
] as const;

export const PILLARS: readonly GridCoord[] = [
  { x: 3, y: 3 },
  { x: 4, y: 3 },
  { x: 3, y: 4 },
  { x: 4, y: 4 },
] as const;

export const INITIAL_AGENT_POSITIONS: readonly GridCoord[] = [
  { x: 0, y: 2 },
  { x: 2, y: 0 },
  { x: 5, y: 0 },
  { x: 7, y: 2 },
  { x: 7, y: 5 },
  { x: 5, y: 7 },
  { x: 2, y: 7 },
  { x: 0, y: 5 },
] as const;

export function isPillar(x: number, y: number): boolean {
  return (x === 3 || x === 4) && (y === 3 || y === 4);
}

export function getTerminalIndexAt(x: number, y: number): number {
  for (let i = 0; i < TERMINALS.length; i++) {
    if (TERMINALS[i].x === x && TERMINALS[i].y === y) return i;
  }
  return -1;
}

export function manhattanDist(a: GridCoord, b: GridCoord): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export interface RendererState {
  matchState: MatchState;
  outcome: Outcome;
  turn: number;
  agentPositions: GridCoord[];
  terminalHacked: boolean[];
  playerAgentId: number | null;
  revealedPlayerId: number | null;
  revealedRogueId: number | null;
  blockchainView: boolean;
  isProcessing: boolean;
  selectedMode: ActionType;
  pendingTagTargetId: number | null;
}

export interface TileInteractionEvent {
  type: "move" | "hack" | "tag" | "stay";
  direction?: Direction;
  terminalIndex?: number;
  targetAgentId?: number;
  tile: GridCoord;
  clientX: number;
  clientY: number;
}
