import { NextResponse } from "next/server";
import { getSessionFromCookieHeader } from "@/lib/auth/session";
import { logger } from "@/lib/logger";
import { getScan, isServableScanKey } from "@/lib/s3";
import { canReadScan } from "@/lib/store";

/**
 * Streams a private prescription scan to the patient or a notified pharmacy.
 *
 * The browser never talks to S3: the object is fetched with the server's
 * credentials and relayed. Access is checked against the stored relationship
 * (patient owner, or a pharmacy this request was sent to), so an unguessable
 * key is not the control.
 */
export async function GET(request: Request, context: { params: Promise<{ key: string[] }> }) {
  const { key } = await context.params;
  const objectKey = key.join("/");

  if (!isServableScanKey(objectKey)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const actor = await getSessionFromCookieHeader(request.headers.get("cookie"));
  if (!actor) {
    return NextResponse.json({ error: "Sign in to view this scan." }, { status: 401 });
  }

  if (!(await canReadScan(actor, objectKey))) {
    logger.warn("scan.denied", { actorId: actor.sub, role: actor.role });
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let object;
  try {
    object = await getScan(objectKey);
  } catch (error) {
    logger.error("scan.read_failed", {
      actorId: actor.sub,
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json({ error: "Scan unavailable" }, { status: 502 });
  }

  if (!object) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const headers: Record<string, string> = {
    "content-type": object.contentType,
    "cache-control": "private, no-store",
    "x-content-type-options": "nosniff",
    "content-disposition": "inline",
  };
  if (object.contentLength) headers["content-length"] = object.contentLength;

  return new Response(object.body, { status: 200, headers });
}
