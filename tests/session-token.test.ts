import { describe, expect, it } from "vitest";
import { SESSION_TTL_SECONDS, signSessionToken, verifySessionToken } from "@/lib/auth/token";

const SECRET = Buffer.from("0123456789abcdef0123456789abcdef", "utf8");
const NOW = 1_800_000_000;

const actor = {
  sub: "patient-demo",
  role: "patient" as const,
  name: "Ada Obi",
};

describe("session tokens", () => {
  it("round-trips a signed identity", () => {
    const token = signSessionToken(actor, SECRET, NOW);
    expect(verifySessionToken(token, SECRET, NOW)).toMatchObject(actor);
  });

  it("rejects a tampered payload", () => {
    const token = signSessionToken(actor, SECRET, NOW);
    const [version, body, signature] = token.split(".");
    const decoded = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    decoded.role = "admin";
    const forgedBody = Buffer.from(JSON.stringify(decoded)).toString("base64url");
    const forged = [version, forgedBody, signature].join(".");

    expect(verifySessionToken(forged, SECRET, NOW)).toBeNull();
  });

  it("rejects a token signed with another key", () => {
    const token = signSessionToken(actor, SECRET, NOW);
    expect(
      verifySessionToken(token, Buffer.from("another-secret-another-secret-32"), NOW),
    ).toBeNull();
  });

  it("expires after the session lifetime", () => {
    const token = signSessionToken(actor, SECRET, NOW);
    expect(verifySessionToken(token, SECRET, NOW + SESSION_TTL_SECONDS - 1)).not.toBeNull();
    expect(verifySessionToken(token, SECRET, NOW + SESSION_TTL_SECONDS + 1)).toBeNull();
  });

  it("rejects malformed tokens", () => {
    expect(verifySessionToken("", SECRET, NOW)).toBeNull();
    expect(verifySessionToken("v1.notbase64", SECRET, NOW)).toBeNull();
    expect(verifySessionToken("v2.abc.def", SECRET, NOW)).toBeNull();
    expect(verifySessionToken(undefined, SECRET, NOW)).toBeNull();
  });
});
