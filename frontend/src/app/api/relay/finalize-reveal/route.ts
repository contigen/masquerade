import { NextResponse } from "next/server";
import {
  keccak256,
  recoverTypedDataAddress,
  type Address,
  type Hex,
} from "viem";
import { MASQUERADE_ABI } from "@/lib/abi";
import { CONTRACT_ADDRESS } from "@/lib/constants";
import { SESSION_TYPES, sessionDomain } from "@/lib/session";
import {
  assertAuthorizedSessionKey,
  assertMatchState,
  getRelayerWalletClient,
  readRelayBody,
  relayHex,
  relayMatchId,
  relayOnce,
  relayTurn,
  RELAY_MATCH_STATE,
  RelayRequestError,
} from "@/lib/relayer.server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await readRelayBody(request);
    const matchId = relayMatchId(body.matchId);
    const turn = relayTurn(body.turn);
    const abiEncodedClearValues = relayHex(
      body.abiEncodedClearValues,
      "decrypted identities"
    );
    const decryptionProof = relayHex(body.decryptionProof, "decryption proof");
    const signature = relayHex(body.signature, "session signature", 65);

    const domain = sessionDomain(CONTRACT_ADDRESS as Address);
    const message = {
      matchId,
      turn,
      clearValuesHash: keccak256(abiEncodedClearValues),
      decryptionProofHash: keccak256(decryptionProof),
    };
    let recoveredAddress: Address;
    try {
      recoveredAddress = await recoverTypedDataAddress({
        domain,
        types: { FinalizeReveal: SESSION_TYPES.FinalizeReveal },
        primaryType: "FinalizeReveal",
        message,
        signature: signature as Hex,
      });
    } catch {
      throw new RelayRequestError("Invalid session signature.", 401);
    }
    await assertAuthorizedSessionKey(matchId, recoveredAddress);
    await assertMatchState(
      matchId,
      RELAY_MATCH_STATE.awaitingReveal,
      turn
    );

    const hash = await relayOnce(signature, () =>
      getRelayerWalletClient().writeContract({
        address: CONTRACT_ADDRESS,
        abi: MASQUERADE_ABI,
        functionName: "finalizeRevealWithSessionKey",
        args: [
          matchId,
          abiEncodedClearValues,
          decryptionProof,
          signature,
        ],
      })
    );
    return NextResponse.json({ hash });
  } catch (error) {
    if (!(error instanceof RelayRequestError)) {
      console.error("Failed to relay match reveal.", error);
    }
    return NextResponse.json(
      {
        error:
          error instanceof RelayRequestError
            ? error.message
            : "Relayer could not finalize this reveal.",
      },
      { status: error instanceof RelayRequestError ? error.status : 502 }
    );
  }
}
