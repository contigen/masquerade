import "server-only";

import {
  createPublicClient,
  createWalletClient,
  http,
  type Address,
  type Chain,
  type Hex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { MASQUERADE_ABI } from "./abi";
import {
  CONTRACT_ADDRESS,
  SEPOLIA_CHAIN_ID,
  SEPOLIA_RPC_URL,
  isContractConfigured,
} from "./constants";

const sepolia = {
  id: SEPOLIA_CHAIN_ID,
  name: "Sepolia",
  nativeCurrency: { name: "Sepolia Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: [SEPOLIA_RPC_URL] } },
  testnet: true,
} as const satisfies Chain;

const publicClient = createPublicClient({
  chain: sepolia,
  transport: http(SEPOLIA_RPC_URL),
});

export class RelayRequestError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

const relayedTransactions = new Map<string, Promise<Hex>>();
export const RELAY_MATCH_STATE = {
  active: 1,
  awaitingTurnResolve: 2,
  awaitingReveal: 3,
} as const;

export async function readRelayBody(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new RelayRequestError("Request body must be valid JSON.", 400);
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new RelayRequestError("Request body must be a JSON object.", 400);
  }
  return body as Record<string, unknown>;
}

export function relayMatchId(value: unknown): bigint {
  if (typeof value !== "string" || !/^[1-9]\d{0,77}$/.test(value)) {
    throw new RelayRequestError("Invalid match ID.", 400);
  }
  return BigInt(value);
}

export function relayTurn(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > 8) {
    throw new RelayRequestError("Invalid turn number.", 400);
  }
  return value;
}

export function relayHex(
  value: unknown,
  field: string,
  byteLength?: number
): Hex {
  if (
    typeof value !== "string" ||
    !/^0x(?:[0-9a-f]{2})*$/i.test(value) ||
    (byteLength !== undefined && value.length !== 2 + byteLength * 2) ||
    (byteLength === undefined && value.length <= 2) ||
    value.length > 200_002
  ) {
    throw new RelayRequestError(`Invalid ${field}.`, 400);
  }
  return value as Hex;
}

export function getRelayerAccount() {
  if (!isContractConfigured()) {
    throw new Error("Sepolia contract address is not configured.");
  }

  const privateKey = process.env.RELAYER_PRIVATE_KEY;
  if (!privateKey || !/^0x[0-9a-f]{64}$/i.test(privateKey)) {
    throw new Error("RELAYER_PRIVATE_KEY is missing or invalid.");
  }

  return privateKeyToAccount(privateKey as Hex);
}

export function getRelayerWalletClient() {
  return createWalletClient({
    account: getRelayerAccount(),
    chain: sepolia,
    transport: http(SEPOLIA_RPC_URL),
  });
}

export async function assertAuthorizedSessionKey(
  matchId: bigint,
  recoveredAddress: Address
) {
  const sessionKey = await publicClient.readContract({
    address: CONTRACT_ADDRESS,
    abi: MASQUERADE_ABI,
    functionName: "matchSessionKey",
    args: [matchId],
  });

  if (
    sessionKey === "0x0000000000000000000000000000000000000000" ||
    sessionKey.toLowerCase() !== recoveredAddress.toLowerCase()
  ) {
    throw new RelayRequestError("Invalid match session authorization.", 401);
  }
}

export async function assertMatchState(
  matchId: bigint,
  expectedState: number,
  expectedTurn: number
) {
  const match = await publicClient.readContract({
    address: CONTRACT_ADDRESS,
    abi: MASQUERADE_ABI,
    functionName: "getMatch",
    args: [matchId],
  });

  if (Number(match[1]) !== expectedState || Number(match[3]) !== expectedTurn) {
    throw new RelayRequestError("Match is not in the expected turn state.", 409);
  }
}

export async function relayOnce(
  key: Hex,
  submit: () => Promise<Hex>
): Promise<Hex> {
  const cached = relayedTransactions.get(key);
  if (cached) return cached;

  const transaction = submit();
  relayedTransactions.set(key, transaction);
  if (relayedTransactions.size > 1000) {
    const oldestKey = relayedTransactions.keys().next().value;
    if (oldestKey) relayedTransactions.delete(oldestKey);
  }
  try {
    return await transaction;
  } catch (error) {
    relayedTransactions.delete(key);
    throw error;
  }
}
