"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  useAccount,
  useChainId,
  usePublicClient,
  useSignTypedData,
  useSwitchChain,
  useWriteContract,
} from "wagmi";
import { decodeEventLog } from "viem";
import { MASQUERADE_ABI } from "@/lib/abi";
import {
  CONTRACT_ADDRESS,
  OUTCOME_META,
  SEPOLIA_CHAIN_ID,
  isContractConfigured,
} from "@/lib/constants";
import {
  AGENT_COUNT,
  ActionType,
  Direction,
  GRID_SIZE,
  GridCoord,
  INITIAL_AGENT_POSITIONS,
  MAX_TURNS,
  MatchState,
  Outcome,
  TERMINALS,
  isPillar,
  manhattanDist,
} from "@/engine/types";
import { soundEngine } from "@/engine/sound";
import { useFhevm } from "./useFhevm";

export interface TxRecord {
  label: string;
  hash: string;
  timestamp: number;
}

export interface CiphertextSnapshot {
  playerHandle: `0x${string}` | null;
  rogueHandle: `0x${string}` | null;
  pendingHandles: `0x${string}`[];
}

export type PlayMode = "onchain" | "sandbox";

const ZERO_HANDLE =
  "0x0000000000000000000000000000000000000000000000000000000000000000" as const;

function randomHex32(): `0x${string}` {
  const bytes = new Uint8Array(32);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 32; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return ("0x" +
    Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")) as `0x${string}`;
}

function applyMoveLocal(pos: GridCoord, dir: Direction): GridCoord {
  let nx = pos.x;
  let ny = pos.y;
  if (dir === Direction.UP && pos.y > 0) ny = pos.y - 1;
  else if (dir === Direction.DOWN && pos.y < GRID_SIZE - 1) ny = pos.y + 1;
  else if (dir === Direction.LEFT && pos.x > 0) nx = pos.x - 1;
  else if (dir === Direction.RIGHT && pos.x < GRID_SIZE - 1) nx = pos.x + 1;

  if (isPillar(nx, ny)) return { ...pos };
  return { x: nx, y: ny };
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export function useMasquerade() {
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const publicClient = usePublicClient({ chainId: SEPOLIA_CHAIN_ID });
  const { writeContractAsync } = useWriteContract();
  const { signTypedDataAsync } = useSignTypedData();
  const { switchChainAsync } = useSwitchChain();

  const contractReady = isContractConfigured();
  const isWrongNetwork = isConnected && chainId !== SEPOLIA_CHAIN_ID;

  const fhevm = useFhevm(Boolean(isConnected && contractReady && !isWrongNetwork));

  const [playMode, setPlayMode] = useState<PlayMode>("onchain");
  const [matchId, setMatchId] = useState<bigint | null>(null);
  const [matchState, setMatchState] = useState<MatchState>(MatchState.IDLE);
  const [outcome, setOutcome] = useState<Outcome>(Outcome.NONE);
  const [turn, setTurn] = useState<number>(1);
  const [agentPositions, setAgentPositions] = useState<GridCoord[]>([
    ...INITIAL_AGENT_POSITIONS,
  ]);
  const [terminalHacked, setTerminalHacked] = useState<boolean[]>([
    false,
    false,
    false,
    false,
  ]);
  const [hackedCount, setHackedCount] = useState<number>(0);

  const [playerAgentId, setPlayerAgentId] = useState<number | null>(null);
  const [revealedPlayerId, setRevealedPlayerId] = useState<number | null>(null);
  const [revealedRogueId, setRevealedRogueId] = useState<number | null>(null);

  const [ciphertexts, setCiphertexts] = useState<CiphertextSnapshot>({
    playerHandle: null,
    rogueHandle: null,
    pendingHandles: [],
  });
  const [txHistory, setTxHistory] = useState<TxRecord[]>([]);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [telemetry, setTelemetry] = useState<string>(
    "> STANDBY // CONNECT SEPOLIA WALLET TO ENTER THE PLAZA."
  );
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Hidden sandbox rogue ID (never exposed to UI until match end)
  const sandboxRogueIdRef = useRef<number>(0);
  const prevHackedCountRef = useRef<number>(0);

  const pushTx = useCallback((label: string, hash: string) => {
    setTxHistory((prev) => [{ label, hash, timestamp: Date.now() }, ...prev].slice(0, 16));
  }, []);

  const syncOnchainMatch = useCallback(
    async (id: bigint) => {
      if (!publicClient || !contractReady) return null;

      const [matchTuple, ctTuple] = await Promise.all([
        publicClient.readContract({
          address: CONTRACT_ADDRESS,
          abi: MASQUERADE_ABI,
          functionName: "getMatch",
          args: [id],
        }),
        publicClient.readContract({
          address: CONTRACT_ADDRESS,
          abi: MASQUERADE_ABI,
          functionName: "getMatchCiphertexts",
          args: [id],
        }),
      ]);

      const [
        ,
        rawState,
        rawOutcome,
        rawTurn,
        agentX,
        agentY,
        termHacked,
        rawHackedCount,
        revPlayer,
        revRogue,
      ] = matchTuple;

      const [playerHandle, rogueHandle, pendingHandles] = ctTuple;

      const positions: GridCoord[] = [];
      for (let i = 0; i < AGENT_COUNT; i++) {
        positions.push({ x: Number(agentX[i]), y: Number(agentY[i]) });
      }

      const nextHacked = Number(rawHackedCount);
      if (nextHacked > prevHackedCountRef.current) {
        soundEngine.playHackSuccess();
      }
      prevHackedCountRef.current = nextHacked;

      const stateEnum = Number(rawState) as MatchState;
      const outcomeEnum = Number(rawOutcome) as Outcome;

      setMatchState(stateEnum);
      setOutcome(outcomeEnum);
      setTurn(Number(rawTurn));
      setAgentPositions(positions);
      setTerminalHacked([...termHacked]);
      setHackedCount(nextHacked);

      if (stateEnum === MatchState.COMPLETED) {
        setRevealedPlayerId(Number(revPlayer));
        setRevealedRogueId(Number(revRogue));
      }

      setCiphertexts({
        playerHandle: playerHandle !== ZERO_HANDLE ? playerHandle : null,
        rogueHandle: rogueHandle !== ZERO_HANDLE ? rogueHandle : null,
        pendingHandles: [...pendingHandles].filter((h) => h !== ZERO_HANDLE),
      });

      return {
        state: stateEnum,
        outcome: outcomeEnum,
        playerHandle,
        rogueHandle,
        pendingHandles: [...pendingHandles] as `0x${string}`[],
      };
    },
    [publicClient, contractReady]
  );

  // Resume existing match on Sepolia if one exists for the connected wallet
  useEffect(() => {
    if (!isConnected || !address || !publicClient || !contractReady || isWrongNetwork) {
      return;
    }
    if (playMode !== "onchain" || matchId !== null) return;

    let cancelled = false;
    (async () => {
      try {
        const latest = await publicClient.readContract({
          address: CONTRACT_ADDRESS,
          abi: MASQUERADE_ABI,
          functionName: "latestMatchId",
          args: [address],
        });
        if (cancelled || latest === 0n) return;
        const snapshot = await syncOnchainMatch(latest);
        if (!cancelled && snapshot && snapshot.state !== MatchState.COMPLETED) {
          setMatchId(latest);
          setTelemetry(
            `> RESUMED MATCH #${latest.toString()} // SIGN EIP-712 PERMIT IF IDENTITY LOCKED.`
          );
        }
      } catch {
        // Fresh wallet or RPC unavailable
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    isConnected,
    address,
    publicClient,
    contractReady,
    isWrongNetwork,
    playMode,
    matchId,
    syncOnchainMatch,
  ]);

  const finalizeRevealOnchain = useCallback(
    async (id: bigint, pHandle: `0x${string}`, rHandle: `0x${string}`) => {
      if (!publicClient) return;
      setTelemetry(
        "> MATCH ENDED // REQUESTING KMS PUBLIC DECRYPTION OF PLAYER & ROGUE IDENTITIES..."
      );
      const decrypted = await fhevm.publicDecryptHandles([pHandle, rHandle]);

      setTelemetry("> VERIFYING KMS SIGNATURES ONCHAIN (FINALIZE_REVEAL)...");
      const txHash = await writeContractAsync({
        address: CONTRACT_ADDRESS,
        abi: MASQUERADE_ABI,
        functionName: "finalizeReveal",
        args: [id, decrypted.abiEncodedClearValues, decrypted.decryptionProof],
      });
      pushTx("finalizeReveal", txHash);
      await publicClient.waitForTransactionReceipt({ hash: txHash });

      const updated = await syncOnchainMatch(id);
      if (updated) {
        const meta = OUTCOME_META[updated.outcome];
        soundEngine.playReveal(meta.won);
        setTelemetry(
          `> IDENTITY REVEAL VERIFIED ONCHAIN // ${meta.title}.`
        );
      }
    },
    [publicClient, fhevm, writeContractAsync, pushTx, syncOnchainMatch]
  );

  // ---------------------------------------------------------------------------
  // Start Match (Onchain Sepolia)
  // ---------------------------------------------------------------------------
  const startMatchOnchain = useCallback(async () => {
    setErrorBanner(null);

    if (!isConnected || !address) {
      setErrorBanner("Connect a Sepolia wallet first.");
      return;
    }
    if (!contractReady) {
      setErrorBanner(
        "Contract address not configured yet. Deploy Masquerade.sol to Sepolia and set NEXT_PUBLIC_CONTRACT_ADDRESS, or launch Local Sandbox."
      );
      return;
    }
    if (isWrongNetwork) {
      try {
        await switchChainAsync({ chainId: SEPOLIA_CHAIN_ID });
      } catch {
        setErrorBanner("Please switch your wallet to Ethereum Sepolia.");
        return;
      }
    }
    if (!publicClient) return;

    setPlayMode("onchain");
    setIsProcessing(true);
    setRevealedPlayerId(null);
    setRevealedRogueId(null);
    setPlayerAgentId(null);
    prevHackedCountRef.current = 0;

    try {
      setTelemetry("> GENERATING ENCRYPTED IDENTITIES VIA FHE.RANDEUINT8() ON SEPOLIA...");
      soundEngine.playFhePulse();

      const txHash = await writeContractAsync({
        address: CONTRACT_ADDRESS,
        abi: MASQUERADE_ABI,
        functionName: "startMatch",
      });
      pushTx("startMatch", txHash);

      const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash });

      let newMatchId: bigint | null = null;
      let playerHandle: `0x${string}` | null = null;

      for (const log of receipt.logs) {
        try {
          const decoded = decodeEventLog({
            abi: MASQUERADE_ABI,
            data: log.data,
            topics: log.topics,
          });
          if (decoded.eventName === "MatchStarted") {
            newMatchId = decoded.args.matchId;
            playerHandle = decoded.args.playerHandle;
          }
        } catch {
          // Skip non-matching logs
        }
      }

      if (newMatchId === null) {
        newMatchId = await publicClient.readContract({
          address: CONTRACT_ADDRESS,
          abi: MASQUERADE_ABI,
          functionName: "latestMatchId",
          args: [address],
        });
      }

      setMatchId(newMatchId);
      const snapshot = await syncOnchainMatch(newMatchId);
      const resolvedPlayerHandle = playerHandle ?? snapshot?.playerHandle ?? null;

      if (resolvedPlayerHandle && resolvedPlayerHandle !== ZERO_HANDLE) {
        setTelemetry(
          "> SIGN EIP-712 PERMIT TO LOCALLY DECRYPT YOUR PRIVATE AGENT ID (FHE.ALLOW)..."
        );
        const myId = await fhevm.decryptUserHandle(
          resolvedPlayerHandle,
          CONTRACT_ADDRESS,
          address,
          (typedData) =>
            signTypedDataAsync({
              domain: typedData.domain,
              types: typedData.types,
              primaryType: typedData.primaryType,
              message: typedData.message,
            } as Parameters<typeof signTypedDataAsync>[0])
        );
        setPlayerAgentId(myId);
        setTelemetry(
          `> IDENTITY DECRYPTED LOCALLY: AGENT #${myId} // BLEND IN & HACK 2 TERMINALS.`
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to start match";
      setErrorBanner(msg.slice(0, 180));
      setTelemetry("> ERROR STARTING MATCH // CHECK WALLET & SEPOLIA RPC.");
    } finally {
      setIsProcessing(false);
    }
  }, [
    isConnected,
    address,
    contractReady,
    isWrongNetwork,
    switchChainAsync,
    publicClient,
    writeContractAsync,
    pushTx,
    syncOnchainMatch,
    fhevm,
    signTypedDataAsync,
  ]);

  // Allow manual re-decryption if user reloaded mid-match
  const decryptMyIdentity = useCallback(async () => {
    if (!address || !ciphertexts.playerHandle || playMode !== "onchain") return;
    setIsProcessing(true);
    setErrorBanner(null);
    try {
      setTelemetry("> SIGN EIP-712 PERMIT TO RE-DECRYPT YOUR PRIVATE AGENT ID...");
      const myId = await fhevm.decryptUserHandle(
        ciphertexts.playerHandle,
        CONTRACT_ADDRESS,
        address,
        (typedData) =>
          signTypedDataAsync({
            domain: typedData.domain,
            types: typedData.types,
            primaryType: typedData.primaryType,
            message: typedData.message,
          } as Parameters<typeof signTypedDataAsync>[0])
      );
      setPlayerAgentId(myId);
      setTelemetry(`> IDENTITY DECRYPTED LOCALLY: AGENT #${myId} // READY FOR ORDERS.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to decrypt identity";
      setErrorBanner(msg.slice(0, 160));
    } finally {
      setIsProcessing(false);
    }
  }, [address, ciphertexts.playerHandle, playMode, fhevm, signTypedDataAsync]);

  // ---------------------------------------------------------------------------
  // Start Match (Local Sandbox Preview — mirrors exact Solidity ruleset)
  // ---------------------------------------------------------------------------
  const startSandboxMatch = useCallback(async () => {
    setErrorBanner(null);
    setPlayMode("sandbox");
    setIsProcessing(true);
    setRevealedPlayerId(null);
    setRevealedRogueId(null);
    setTxHistory([]);
    prevHackedCountRef.current = 0;

    setTelemetry("> [SANDBOX] SAMPLING FHE.RANDEUINT8() IDENTITIES...");
    soundEngine.playFhePulse();
    await sleep(320);

    const pId = Math.floor(Math.random() * AGENT_COUNT);
    const offset = 1 + Math.floor(Math.random() * (AGENT_COUNT - 1));
    const rId = (pId + offset) % AGENT_COUNT;
    sandboxRogueIdRef.current = rId;

    setMatchId(1n);
    setMatchState(MatchState.ACTIVE);
    setOutcome(Outcome.NONE);
    setTurn(1);
    setAgentPositions([...INITIAL_AGENT_POSITIONS]);
    setTerminalHacked([false, false, false, false]);
    setHackedCount(0);
    setPlayerAgentId(pId);
    setCiphertexts({
      playerHandle: randomHex32(),
      rogueHandle: randomHex32(),
      pendingHandles: [],
    });
    setTelemetry(
      `> [SANDBOX] LOCAL IDENTITY DECRYPTED: AGENT #${pId} // HACK 2 TERMINALS OR TAG ROGUE.`
    );
    setIsProcessing(false);
  }, []);

  // ---------------------------------------------------------------------------
  // Submit + Resolve Turn (Onchain Sepolia OR Local Sandbox)
  // ---------------------------------------------------------------------------
  const executeTurn = useCallback(
    async (dir: Direction, action: ActionType, targetId = 0) => {
      if (isProcessing || matchState !== MatchState.ACTIVE) return;
      setErrorBanner(null);
      setIsProcessing(true);

      // ----- LOCAL SANDBOX PATH -----
      if (playMode === "sandbox") {
        try {
          soundEngine.playFhePulse();
          setTelemetry(
            "> [SANDBOX] ENCRYPTING INPUTS... > ROUTING 8 AGENTS VIA FHE.SELECT..."
          );
          setMatchState(MatchState.AWAITING_TURN_RESOLVE);
          setCiphertexts((prev) => ({
            ...prev,
            pendingHandles: Array.from({ length: 10 }, () => randomHex32()),
          }));
          await sleep(460);

          const pId = playerAgentId ?? 0;
          const rId = sandboxRogueIdRef.current;
          const effectivePlayerDir =
            action === ActionType.MOVE ? dir : Direction.STAY;

          // Rogue AI (50% patrol toward unhacked terminal, 50% crowd blend)
          let rogueTargetIdx = (turn - 1) % 4;
          for (let off = 0; off < 4; off++) {
            const c = (rogueTargetIdx + off) % 4;
            if (!terminalHacked[c]) {
              rogueTargetIdx = c;
              break;
            }
          }
          const rPos = agentPositions[rId];
          const tCoord = TERMINALS[rogueTargetIdx];
          let rogueDir = Math.floor(Math.random() * 5) as Direction;
          if (Math.random() < 0.5) {
            if (rPos.x < tCoord.x) rogueDir = Direction.RIGHT;
            else if (rPos.x > tCoord.x) rogueDir = Direction.LEFT;
            else if (rPos.y < tCoord.y) rogueDir = Direction.DOWN;
            else if (rPos.y > tCoord.y) rogueDir = Direction.UP;
          }

          const nextPositions = agentPositions.map((pos, idx) => {
            const moveDir =
              idx === pId
                ? effectivePlayerDir
                : idx === rId
                ? rogueDir
                : (Math.floor(Math.random() * 5) as Direction);
            return applyMoveLocal(pos, moveDir);
          });

          const nextHacked = [...terminalHacked];
          let nextHackedCount = hackedCount;
          if (action === ActionType.HACK) {
            const pCur = agentPositions[pId];
            for (let t = 0; t < 4; t++) {
              if (!nextHacked[t] && manhattanDist(pCur, TERMINALS[t]) <= 1) {
                nextHacked[t] = true;
                nextHackedCount += 1;
                soundEngine.playHackSuccess();
                break;
              }
            }
          }

          setAgentPositions(nextPositions);
          setTerminalHacked(nextHacked);
          setHackedCount(nextHackedCount);

          let endOutcome: Outcome | null = null;
          if (action === ActionType.TAG) {
            endOutcome =
              targetId === rId ? Outcome.PLAYER_TAG_WIN : Outcome.WRONG_TAG;
          } else if (nextHackedCount >= 2) {
            endOutcome = Outcome.PLAYER_HACK_WIN;
          } else if (
            nextPositions[pId].x === nextPositions[rId].x &&
            nextPositions[pId].y === nextPositions[rId].y
          ) {
            endOutcome = Outcome.ROGUE_CAUGHT;
          } else if (turn >= MAX_TURNS) {
            endOutcome = Outcome.TIMEOUT;
          }

          if (endOutcome !== null) {
            setOutcome(endOutcome);
            setMatchState(MatchState.AWAITING_REVEAL);
            setTelemetry(
              "> [SANDBOX] VERIFYING KMS REVEAL SIGNATURES FOR PLAYER & ROGUE..."
            );
            await sleep(550);
            setRevealedPlayerId(pId);
            setRevealedRogueId(rId);
            setMatchState(MatchState.COMPLETED);
            const meta = OUTCOME_META[endOutcome];
            soundEngine.playReveal(meta.won);
            setTelemetry(`> [SANDBOX] ${meta.title} // IDENTITIES REVEALED.`);
          } else {
            const nextTurn = turn + 1;
            setTurn(nextTurn);
            setMatchState(MatchState.ACTIVE);
            setTelemetry(
              `> [SANDBOX] TURN ${turn} RESOLVED VIA KMS PROOF // TURN ${nextTurn} OF ${MAX_TURNS} ACTIVE.`
            );
          }
        } finally {
          setIsProcessing(false);
        }
        return;
      }

      // ----- LIVE SEPOLIA ONCHAIN FHEVM PATH -----
      if (!address || !publicClient || matchId === null) {
        setIsProcessing(false);
        return;
      }

      try {
        soundEngine.playFhePulse();
        setTelemetry(
          "> ENCRYPTING DIRECTION & ACTION WITH ZAMA TFHE (CREATE_ENCRYPTED_INPUT)..."
        );
        const enc = await fhevm.encryptTurn(
          CONTRACT_ADDRESS,
          address,
          dir,
          action,
          targetId
        );

        setTelemetry(
          "> SUBMITTING CIPHERTEXTS // ROUTING 8 AGENTS VIA FHE.SELECT ON SEPOLIA..."
        );
        const submitHash = await writeContractAsync({
          address: CONTRACT_ADDRESS,
          abi: MASQUERADE_ABI,
          functionName: "submitTurn",
          args: [
            matchId,
            enc.encDir,
            enc.encAction,
            enc.encTargetId,
            enc.inputProof,
          ],
        });
        pushTx(`submitTurn (T${turn})`, submitHash);
        await publicClient.waitForTransactionReceipt({ hash: submitHash });

        const midSnapshot = await syncOnchainMatch(matchId);
        if (!midSnapshot) throw new Error("Failed to read pending turn handles");

        setTelemetry(
          "> REQUESTING ZAMA KMS PUBLIC DECRYPTION FOR 10 TURN HANDLES..."
        );
        const decrypted = await fhevm.publicDecryptHandles(
          midSnapshot.pendingHandles
        );

        setTelemetry(
          "> VERIFYING KMS SIGNATURES ONCHAIN (FHE.CHECKSIGNATURES -> RESOLVE_TURN)..."
        );
        const resolveHash = await writeContractAsync({
          address: CONTRACT_ADDRESS,
          abi: MASQUERADE_ABI,
          functionName: "resolveTurn",
          args: [
            matchId,
            decrypted.abiEncodedClearValues,
            decrypted.decryptionProof,
          ],
        });
        pushTx(`resolveTurn (T${turn})`, resolveHash);
        await publicClient.waitForTransactionReceipt({ hash: resolveHash });

        const postSnapshot = await syncOnchainMatch(matchId);

        if (postSnapshot && postSnapshot.state === MatchState.AWAITING_REVEAL) {
          await finalizeRevealOnchain(
            matchId,
            postSnapshot.playerHandle,
            postSnapshot.rogueHandle
          );
        } else {
          setTelemetry(
            `> TURN ${turn} RESOLVED ONCHAIN // 8 AGENTS MOVED UNDER FHE COVER.`
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Turn execution failed";
        setErrorBanner(msg.slice(0, 180));
        setTelemetry("> TURN INTERRUPTED // CHECK INSPECTOR OR RESUME PENDING STEP.");
        if (matchId !== null) {
          await syncOnchainMatch(matchId).catch(() => {});
        }
      } finally {
        setIsProcessing(false);
      }
    },
    [
      isProcessing,
      matchState,
      playMode,
      playerAgentId,
      turn,
      terminalHacked,
      agentPositions,
      hackedCount,
      address,
      publicClient,
      matchId,
      fhevm,
      writeContractAsync,
      pushTx,
      syncOnchainMatch,
      finalizeRevealOnchain,
    ]
  );

  // Resume pending KMS resolution if page refreshed during AWAITING_TURN_RESOLVE or AWAITING_REVEAL
  const resumePendingOnchain = useCallback(async () => {
    if (
      playMode !== "onchain" ||
      matchId === null ||
      !publicClient ||
      isProcessing
    ) {
      return;
    }
    setIsProcessing(true);
    setErrorBanner(null);
    try {
      const snap = await syncOnchainMatch(matchId);
      if (!snap) return;

      if (snap.state === MatchState.AWAITING_TURN_RESOLVE) {
        setTelemetry("> RESUMING KMS PUBLIC DECRYPTION FOR PENDING TURN...");
        const decrypted = await fhevm.publicDecryptHandles(snap.pendingHandles);
        const resolveHash = await writeContractAsync({
          address: CONTRACT_ADDRESS,
          abi: MASQUERADE_ABI,
          functionName: "resolveTurn",
          args: [
            matchId,
            decrypted.abiEncodedClearValues,
            decrypted.decryptionProof,
          ],
        });
        pushTx(`resolveTurn (resume)`, resolveHash);
        await publicClient.waitForTransactionReceipt({ hash: resolveHash });

        const postSnap = await syncOnchainMatch(matchId);
        if (postSnap && postSnap.state === MatchState.AWAITING_REVEAL) {
          await finalizeRevealOnchain(
            matchId,
            postSnap.playerHandle,
            postSnap.rogueHandle
          );
        }
      } else if (snap.state === MatchState.AWAITING_REVEAL) {
        await finalizeRevealOnchain(matchId, snap.playerHandle, snap.rogueHandle);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to resume step";
      setErrorBanner(msg.slice(0, 180));
    } finally {
      setIsProcessing(false);
    }
  }, [
    playMode,
    matchId,
    publicClient,
    isProcessing,
    syncOnchainMatch,
    fhevm,
    writeContractAsync,
    pushTx,
    finalizeRevealOnchain,
  ]);

  const resetToIdle = useCallback(() => {
    setMatchId(null);
    setMatchState(MatchState.IDLE);
    setOutcome(Outcome.NONE);
    setTurn(1);
    setAgentPositions([...INITIAL_AGENT_POSITIONS]);
    setTerminalHacked([false, false, false, false]);
    setHackedCount(0);
    setPlayerAgentId(null);
    setRevealedPlayerId(null);
    setRevealedRogueId(null);
    setCiphertexts({ playerHandle: null, rogueHandle: null, pendingHandles: [] });
    setErrorBanner(null);
    prevHackedCountRef.current = 0;
  }, []);

  return {
    playMode,
    contractReady,
    isConnected,
    isWrongNetwork,
    address,
    fhevmStatus: fhevm.status,
    fhevmError: fhevm.error,
    matchId,
    matchState,
    outcome,
    turn,
    agentPositions,
    terminalHacked,
    hackedCount,
    playerAgentId,
    revealedPlayerId,
    revealedRogueId,
    ciphertexts,
    txHistory,
    isProcessing,
    telemetry,
    errorBanner,
    startMatchOnchain,
    startSandboxMatch,
    executeTurn,
    decryptMyIdentity,
    resumePendingOnchain,
    resetToIdle,
  };
}
