import { createHash, timingSafeEqual, createHmac } from "node:crypto";
import { cookies } from "next/headers";
import { config, isProduction } from "@/lib/config";
import { logger } from "@/lib/logger";
import { signSessionToken, verifySessionToken, type SessionActor } from "./token";

const COOKIE_NAME = "md_session";
const DEVELOPMENT_SECRET = "meddeliba-development-session-secret-rotate-me-before-any-deployment";

let warnedAboutDevSecret = false;

/**
 * The signing key is derived to a fixed 32 bytes so a short configured secret
 * still produces a strong HMAC key. Production refuses to sign without one.
 */
function sessionSecret(): Buffer {
  const configured = config().MEDDELIBA_SESSION_SECRET;
  if (configured) return createHash("sha256").update(configured, "utf8").digest();

  if (isProduction()) {
    throw new Error(
      "MEDDELIBA_SESSION_SECRET is not set. Refusing to sign sessions in production.",
    );
  }

  if (!warnedAboutDevSecret) {
    warnedAboutDevSecret = true;
    logger.warn("auth.dev_secret_in_use", {
      outcome: "set MEDDELIBA_SESSION_SECRET to remove this warning",
    });
  }
  return createHash("sha256").update(DEVELOPMENT_SECRET, "utf8").digest();
}

/** Constant-time comparison, so a wrong access code leaks no timing signal. */
export function accessCodeMatches(input: string): boolean {
  const configured = config().MEDDELIBA_ACCESS_CODE;
  const expected = configured ?? (isProduction() ? null : "meddeliba-demo");
  if (!expected) return false;

  const presented = createHash("sha256").update(input, "utf8").digest();
  const wanted = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(presented, wanted);
}

export async function createSession(actor: Omit<SessionActor, "iat" | "exp">): Promise<void> {
  const token = signSessionToken(actor, sessionSecret());
  const store = await cookies();

  store.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction(),
    path: "/",
    maxAge: 8 * 60 * 60,
  });
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  store.set(COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isProduction(),
    path: "/",
    maxAge: 0,
  });
}

export async function getSession(): Promise<SessionActor | null> {
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  return verifySessionToken(token, sessionSecret());
}

export async function getSessionFromCookieHeader(
  header: string | null,
): Promise<SessionActor | null> {
  if (!header) return null;
  const match = header
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE_NAME}=`));
  if (!match) return null;
  const token = decodeURIComponent(match.slice(COOKIE_NAME.length + 1));
  return verifySessionToken(token, sessionSecret());
}

/** Exported for the sign-in audit trail and tests. */
export function sessionFingerprint(actor: SessionActor): string {
  return createHmac("sha256", "meddeliba-fingerprint")
    .update(`${actor.sub}:${actor.role}`)
    .digest("hex")
    .slice(0, 12);
}
