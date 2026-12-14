/**
 * Fixed-window rate limiting for the few endpoints that deserve it.
 *
 * This map is per process. On Amplify's SSR compute (Lambda), each instance has
 * its own window, so the limit is a safety net against a hot instance retrying
 * a credential, not a global quota. A shared counter belongs in ElastiCache or
 * DynamoDB before this carries real traffic; that swap is isolated here.
 */

interface Window {
  count: number;
  resetAt: number;
}

const windows = new Map<string, Window>();
const MAX_TRACKED_KEYS = 10_000;

export interface RateLimitResult {
  ok: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now(),
): RateLimitResult {
  if (windows.size > MAX_TRACKED_KEYS) {
    for (const [candidate, window] of windows) {
      if (window.resetAt <= now) windows.delete(candidate);
    }
  }

  const existing = windows.get(key);
  if (!existing || existing.resetAt <= now) {
    windows.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, remaining: limit - 1, retryAfterSeconds: 0 };
  }

  existing.count += 1;
  const remaining = Math.max(0, limit - existing.count);
  return {
    ok: existing.count <= limit,
    remaining,
    retryAfterSeconds: Math.ceil((existing.resetAt - now) / 1000),
  };
}
