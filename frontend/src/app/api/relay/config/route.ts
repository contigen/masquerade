import { NextResponse } from "next/server";
import { getRelayerAccount } from "@/lib/relayer.server";

export const runtime = "nodejs";

export async function GET() {
  try {
    return NextResponse.json({ address: getRelayerAccount().address });
  } catch (error) {
    console.error("Session relayer is not configured.", error);
    return NextResponse.json(
      { error: "Live session relay is not configured." },
      { status: 503 }
    );
  }
}
