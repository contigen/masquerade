import { isAddress, type Address, type Hex } from "viem";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function readResponse(response: Response): Promise<Record<string, unknown>> {
  let value: unknown;
  try {
    value = await response.json();
  } catch {
    throw new Error("Relay service returned an invalid response.");
  }
  if (!isRecord(value)) {
    throw new Error("Relay service returned an invalid response.");
  }
  return value;
}

export async function getRelayerAddress(): Promise<Address> {
  const response = await fetch("/api/relay/config");
  const body = await readResponse(response);
  if (!response.ok || typeof body.address !== "string" || !isAddress(body.address)) {
    throw new Error(
      typeof body.error === "string"
        ? body.error
        : "Live session relay is not configured."
    );
  }
  return body.address;
}

export async function relayTransaction(
  path: string,
  payload: Record<string, string | number>
): Promise<Hex> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  const body = await readResponse(response);
  if (
    !response.ok ||
    typeof body.hash !== "string" ||
    !/^0x[0-9a-f]{64}$/i.test(body.hash)
  ) {
    throw new Error(
      typeof body.error === "string"
        ? body.error
        : "Relayer transaction failed."
    );
  }
  return body.hash as Hex;
}
