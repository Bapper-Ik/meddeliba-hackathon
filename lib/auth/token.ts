import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

/**
 * Session tokens are signed, not encrypted, and are only ever read on the server.
 *
 * The cookie carries a role so a page can render the right shell without a
 * database round trip, but every privileged action re-checks the resource the
 * actor is touching. A forged role is therefore useless without the signing key.
 */

export const ROLES = ["patient", "pharmacy", "rider", "admin"] as const;

export type Role = (typeof ROLES)[number];

export const SESSION_TTL_SECONDS = 8 * 60 * 60;

const payloadSchema = z.object({
  sub: z.string().min(1).max(64),
  role: z.enum(ROLES),
  name: z.string().min(1).max(120),
  merchantId: z.string().min(1).max(64).optional(),
  merchantSlug: z.string().min(1).max(64).optional(),
  courierId: z.string().min(1).max(64).optional(),
  courierSlug: z.string().min(1).max(64).optional(),
  iat: z.number().int().nonnegative(),
  exp: z.number().int().nonnegative(),
});

export type SessionActor = z.infer<typeof payloadSchema>;

const TOKEN_VERSION = "v1";

export function signSessionToken(
  actor: Omit<SessionActor, "iat" | "exp">,
  secret: Buffer,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): string {
  const payload: SessionActor = {
    ...actor,
    iat: nowSeconds,
    exp: nowSeconds + SESSION_TTL_SECONDS,
  };
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = createHmac("sha256", secret)
    .update(`${TOKEN_VERSION}.${body}`)
    .digest("base64url");
  return `${TOKEN_VERSION}.${body}.${signature}`;
}

export function verifySessionToken(
  token: string | undefined | null,
  secret: Buffer,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): SessionActor | null {
  if (!token) return null;

  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== TOKEN_VERSION) return null;

  const [, body, signature] = parts;
  if (!body || !signature) return null;

  const expected = createHmac("sha256", secret).update(`${TOKEN_VERSION}.${body}`).digest();
  const presented = Buffer.from(signature, "base64url");
  if (presented.length !== expected.length) return null;
  if (!timingSafeEqual(presented, expected)) return null;

  let decoded: unknown;
  try {
    decoded = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return null;
  }

  const parsed = payloadSchema.safeParse(decoded);
  if (!parsed.success) return null;
  if (parsed.data.exp <= nowSeconds) return null;

  return parsed.data;
}
