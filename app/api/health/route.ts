import { NextResponse } from "next/server";
import { config } from "@/lib/config";

export const dynamic = "force-dynamic";

/**
 * Liveness plus a non-secret view of the configuration the runtime actually
 * received. Never returns a key, only whether it is present.
 */
export async function GET() {
  try {
    const cfg = config();
    return NextResponse.json({
      ok: true,
      environment: cfg.NODE_ENV,
      region: cfg.MEDDELIBA_AWS_REGION,
      table: cfg.MEDDELIBA_TABLE,
      sessionSecret: cfg.MEDDELIBA_SESSION_SECRET ? "present" : "missing",
      accessCode: cfg.MEDDELIBA_ACCESS_CODE ? "present" : "missing",
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : "unknown configuration error",
      },
      { status: 500 },
    );
  }
}
