"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  FhevmInstance,
  PublicDecryptResults,
} from "@zama-fhe/relayer-sdk/web";
import { SEPOLIA_RPC_URL } from "@/lib/constants";

export type FhevmStatus = "idle" | "initializing" | "ready" | "error";

export interface EncryptedTurnPayload {
  encDir: `0x${string}`;
  encAction: `0x${string}`;
  encTargetId: `0x${string}`;
  inputProof: `0x${string}`;
}

interface SessionPermit {
  publicKey: string;
  privateKey: string;
  signature: string;
  startTimestamp: number;
  durationDays: number;
  userAddress: string;
  contractAddress: string;
}

function bytesToHex(bytes: Uint8Array | string): `0x${string}` {
  if (typeof bytes === "string") {
    return (bytes.startsWith("0x") ? bytes : `0x${bytes}`) as `0x${string}`;
  }
  let hex = "0x";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex as `0x${string}`;
}

let sharedInstancePromise: Promise<FhevmInstance> | null = null;

async function loadFhevmInstance(): Promise<FhevmInstance> {
  if (sharedInstancePromise) return sharedInstancePromise;

  sharedInstancePromise = (async () => {
    const sdk = await import("@zama-fhe/relayer-sdk/web");
    await sdk.initSDK({
      tfheParams: "/wasm/tfhe_bg.wasm",
      kmsParams: "/wasm/kms_lib_bg.wasm",
    });

    const ethProvider =
      typeof window !== "undefined" &&
      (window as unknown as { ethereum?: unknown }).ethereum
        ? (window as unknown as { ethereum: unknown }).ethereum
        : SEPOLIA_RPC_URL;

    const instance = await sdk.createInstance({
      ...sdk.SepoliaConfig,
      network: ethProvider as Parameters<typeof sdk.createInstance>[0]["network"],
    });

    return instance;
  })().catch((err) => {
    sharedInstancePromise = null;
    throw err;
  });

  return sharedInstancePromise;
}

export type SignTypedDataFn = (args: {
  domain: Record<string, unknown>;
  types: Record<string, readonly { name: string; type: string }[]>;
  primaryType: string;
  message: Record<string, unknown>;
}) => Promise<`0x${string}`>;

export function useFhevm(enabled: boolean) {
  const [instance, setInstance] = useState<FhevmInstance | null>(null);
  const [status, setStatus] = useState<FhevmStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const permitCacheRef = useRef<SessionPermit | null>(null);

  const initialize = useCallback(async (): Promise<FhevmInstance> => {
    if (instance) return instance;
    setStatus("initializing");
    setError(null);
    try {
      const fhe = await loadFhevmInstance();
      setInstance(fhe);
      setStatus("ready");
      return fhe;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to initialize Zama FHEVM SDK";
      setError(msg);
      setStatus("error");
      throw err;
    }
  }, [instance]);

  useEffect(() => {
    if (!enabled || instance || status === "initializing") return;
    void initialize().catch(() => {
      // Handled in state
    });
  }, [enabled, instance, status, initialize]);

  const encryptTurn = useCallback(
    async (
      contractAddress: `0x${string}`,
      userAddress: `0x${string}`,
      dir: number,
      action: number,
      targetId: number
    ): Promise<EncryptedTurnPayload> => {
      const fhe = await initialize();
      const input = fhe.createEncryptedInput(contractAddress, userAddress);
      input.add8(dir);
      input.add8(action);
      input.add8(targetId);
      const { handles, inputProof } = await input.encrypt();

      return {
        encDir: bytesToHex(handles[0]),
        encAction: bytesToHex(handles[1]),
        encTargetId: bytesToHex(handles[2]),
        inputProof: bytesToHex(inputProof),
      };
    },
    [initialize]
  );

  const decryptUserHandle = useCallback(
    async (
      handle: `0x${string}`,
      contractAddress: `0x${string}`,
      userAddress: `0x${string}`,
      signTypedData: SignTypedDataFn
    ): Promise<number> => {
      const fhe = await initialize();

      // Reuse EIP-712 permit once per session for this wallet + contract
      let permit = permitCacheRef.current;
      const nowSec = Math.floor(Date.now() / 1000);
      const permitValid =
        permit &&
        permit.userAddress.toLowerCase() === userAddress.toLowerCase() &&
        permit.contractAddress.toLowerCase() === contractAddress.toLowerCase() &&
        nowSec < permit.startTimestamp + permit.durationDays * 86400 - 300;

      if (!permitValid) {
        const keypair = fhe.generateKeypair();
        const startTimestamp = nowSec;
        const durationDays = 1;
        const eip712 = fhe.createEIP712(
          keypair.publicKey,
          [contractAddress],
          startTimestamp,
          durationDays
        );

        const typesWithoutDomain = { ...eip712.types } as Record<
          string,
          readonly { name: string; type: string }[]
        >;
        delete typesWithoutDomain.EIP712Domain;

        const signature = await signTypedData({
          domain: eip712.domain as unknown as Record<string, unknown>,
          types: typesWithoutDomain,
          primaryType: eip712.primaryType,
          message: eip712.message as unknown as Record<string, unknown>,
        });

        permit = {
          publicKey: keypair.publicKey,
          privateKey: keypair.privateKey,
          signature: signature.replace(/^0x/, ""),
          startTimestamp,
          durationDays,
          userAddress,
          contractAddress,
        };
        permitCacheRef.current = permit;
      }

      const activePermit = permit!;
      const result = await fhe.userDecrypt(
        [{ handle, contractAddress }],
        activePermit.privateKey,
        activePermit.publicKey,
        activePermit.signature,
        [contractAddress],
        userAddress,
        activePermit.startTimestamp,
        activePermit.durationDays
      );

      const raw =
        result[handle] ??
        result[handle.toLowerCase() as `0x${string}`] ??
        Object.values(result)[0];

      return Number(raw);
    },
    [initialize]
  );

  const publicDecryptHandles = useCallback(
    async (handles: `0x${string}`[]): Promise<PublicDecryptResults> => {
      const fhe = await initialize();
      return await fhe.publicDecrypt(handles);
    },
    [initialize]
  );

  return {
    instance,
    status,
    error,
    initialize,
    encryptTurn,
    decryptUserHandle,
    publicDecryptHandles,
  };
}
