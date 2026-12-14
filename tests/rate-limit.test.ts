import { describe, expect, it } from "vitest";
import { rateLimit } from "@/lib/rate-limit";

describe("rate limiting", () => {
  it("allows exactly the configured number of attempts", () => {
    const key = `test-${Math.random()}`;
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      expect(rateLimit(key, 5, 60_000, 1_000).ok).toBe(true);
    }
    expect(rateLimit(key, 5, 60_000, 1_000).ok).toBe(false);
  });

  it("reports a retry delay inside the window", () => {
    const key = `test-${Math.random()}`;
    rateLimit(key, 1, 60_000, 1_000);
    const blocked = rateLimit(key, 1, 60_000, 11_000);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterSeconds).toBe(50);
  });

  it("opens a new window once the old one expires", () => {
    const key = `test-${Math.random()}`;
    rateLimit(key, 1, 60_000, 1_000);
    expect(rateLimit(key, 1, 60_000, 61_001).ok).toBe(true);
  });
});
