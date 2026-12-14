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
    const encDir = relayHex(body.encDir, "encrypted direction", 32);
    const encAction = relayHex(body.encAction, "encrypted action", 32);
    const encTargetId = relayHex(body.encTargetId, "encrypted target", 32);
    const inputProof = relayHex(body.inputProof, "input proof");
    const signature = relayHex(body.signature, "session signature", 65);

    const domain = sessionDomain(CONTRACT_ADDRESS as Address);
    const message = {
      matchId,
      turn,
      encDir,
      encAction,
      encTargetId,
      inputProofHash: keccak256(inputProof),
    };
    let recoveredAddress: Address;
    try {
      recoveredAddress = await recoverTypedDataAddress({
        domain,
        types: { TurnSubmission: SESSION_TYPES.TurnSubmission },
        primaryType: "TurnSubmission",
        message,
        signature: signature as Hex,
      });
    } catch {
      throw new RelayRequestError("Invalid session signature.", 401);
    }
    await assertAuthorizedSessionKey(matchId, recoveredAddress);
    await assertMatchState(matchId, RELAY_MATCH_STATE.active, turn);

    const hash = await relayOnce(signature, () =>
      getRelayerWalletClient().writeContract({
        address: CONTRACT_ADDRESS,
        abi: MASQUERADE_ABI,
        functionName: "submitTurnWithSessionKey",
        args: [matchId, encDir, encAction, encTargetId, inputProof, signature],
      })
    );
    return NextResponse.json({ hash });
  } catch (error) {
    if (!(error instanceof RelayRequestError)) {
      console.error("Failed to relay encrypted turn submission.", error);
    }
    return NextResponse.json(
      {
        error:
          error instanceof RelayRequestError
            ? error.message
            : "Relayer could not submit this turn.",
      },
      { status: error instanceof RelayRequestError ? error.status : 502 }
    );
  }
}
