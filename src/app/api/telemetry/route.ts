import { NextResponse } from "next/server";
import { getLiveTelemetry } from "@/lib/protocol/adapter";

export async function GET() {
  try {
    const telemetry = await getLiveTelemetry();
    return NextResponse.json(telemetry, {
      status: 200,
      headers: {
        "Cache-Control": "s-maxage=10, stale-while-revalidate=20",
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Robinhood Chain (4663) RPC unreachable";
    return NextResponse.json(
      {
        error: "TELEMETRY_UNAVAILABLE",
        chainId: 4663,
        message,
      },
      {
        status: 503,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  }
}
