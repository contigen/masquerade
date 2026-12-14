import type { Address } from "viem";
import { SEPOLIA_CHAIN_ID } from "./constants";

export const SESSION_TYPES = {
  TurnSubmission: [
    { name: "matchId", type: "uint256" },
    { name: "turn", type: "uint8" },
    { name: "encDir", type: "bytes32" },
    { name: "encAction", type: "bytes32" },
    { name: "encTargetId", type: "bytes32" },
    { name: "inputProofHash", type: "bytes32" },
  ],
  TurnResolution: [
    { name: "matchId", type: "uint256" },
    { name: "turn", type: "uint8" },
    { name: "clearValuesHash", type: "bytes32" },
    { name: "decryptionProofHash", type: "bytes32" },
  ],
  FinalizeReveal: [
    { name: "matchId", type: "uint256" },
    { name: "turn", type: "uint8" },
    { name: "clearValuesHash", type: "bytes32" },
    { name: "decryptionProofHash", type: "bytes32" },
  ],
} as const;

export function sessionDomain(contractAddress: Address) {
  return {
    name: "Masquerade",
    version: "1",
    chainId: SEPOLIA_CHAIN_ID,
    verifyingContract: contractAddress,
  } as const;
}
