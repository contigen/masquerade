import { Outcome } from "@/engine/types";

export const SEPOLIA_CHAIN_ID = 11155111;

export const DEFAULT_CONTRACT_ADDRESS = "0x94FE47cE974afd40AF989d82a11598C1449311Ac" as const;

const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

export const CONTRACT_ADDRESS = (process.env.NEXT_PUBLIC_CONTRACT_ADDRESS ||
  DEFAULT_CONTRACT_ADDRESS) as `0x${string}`;

export const SEPOLIA_RPC_URL =
  process.env.NEXT_PUBLIC_SEPOLIA_RPC_URL ||
  "https://ethereum-sepolia-rpc.publicnode.com";

export const SEPOLIA_ETHERSCAN_BASE = "https://sepolia.etherscan.io";

export function isContractConfigured(): boolean {
  return (
    /^0x[a-fA-F0-9]{40}$/.test(CONTRACT_ADDRESS) &&
    CONTRACT_ADDRESS.toLowerCase() !== ZERO_ADDRESS
  );
}

export function txUrl(hash: string): string {
  return `${SEPOLIA_ETHERSCAN_BASE}/tx/${hash}`;
}

export function addressUrl(addr: string): string {
  return `${SEPOLIA_ETHERSCAN_BASE}/address/${addr}`;
}

export function shortHex(hex: string, prefix = 6, suffix = 4): string {
  if (!hex || hex.length <= prefix + suffix + 2) return hex;
  return `${hex.slice(0, prefix)}...${hex.slice(-suffix)}`;
}

export const OUTCOME_META: Record<
  Outcome,
  {
    title: string;
    subtitle: string;
    won: boolean;
    accent: "emerald" | "crimson" | "amber";
  }
> = {
  [Outcome.NONE]: {
    title: "MATCH ACTIVE",
    subtitle: "Infiltrate the plaza under cryptographic cover.",
    won: false,
    accent: "amber",
  },
  [Outcome.PLAYER_HACK_WIN]: {
    title: "INFILTRATION COMPLETE",
    subtitle: "2 Data Terminals silently breached before detection.",
    won: true,
    accent: "emerald",
  },
  [Outcome.PLAYER_TAG_WIN]: {
    title: "ROGUE NEUTRALIZED",
    subtitle: "You identified and tagged the encrypted Rogue Agent.",
    won: true,
    accent: "emerald",
  },
  [Outcome.ROGUE_CAUGHT]: {
    title: "COVER BLOWN",
    subtitle: "The onchain Rogue Agent intercepted your tile.",
    won: false,
    accent: "crimson",
  },
  [Outcome.WRONG_TAG]: {
    title: "FALSE ACCUSATION",
    subtitle: "You spent your single Tag on an innocent NPC.",
    won: false,
    accent: "crimson",
  },
  [Outcome.TIMEOUT]: {
    title: "WINDOW EXPIRED",
    subtitle: "Turn 8 concluded with fewer than 2 terminals hacked.",
    won: false,
    accent: "crimson",
  },
};
