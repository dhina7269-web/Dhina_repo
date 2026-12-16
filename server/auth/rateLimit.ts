/**
 * Small in-memory limiter for failed sign-ins. One server process is expected;
 * with several processes each keeps its own count, which is still a useful brake.
 */
type Entry = { count: number; resetAt: number };

export function createLimiter(max: number, windowMs: number) {
  const hits = new Map<string, Entry>();

  function sweep(now: number) {
    if (hits.size < 5000) return;
    hits.forEach((e, k) => {
      if (e.resetAt <= now) hits.delete(k);
    });
  }

  return {
    /** Milliseconds until the key may try again, or 0 when it is not blocked. */
    blockedFor(key: string, now = Date.now()): number {
      const e = hits.get(key);
      if (!e || e.resetAt <= now) return 0;
      return e.count >= max ? e.resetAt - now : 0;
    },
    fail(key: string, now = Date.now()) {
      sweep(now);
      const e = hits.get(key);
      if (!e || e.resetAt <= now) hits.set(key, { count: 1, resetAt: now + windowMs });
      else e.count += 1;
    },
    reset(key: string) {
      hits.delete(key);
    },
  };
}

/** 5 failed attempts per email per 15 minutes, 20 per IP per 15 minutes. */
export const loginByEmail = createLimiter(5, 15 * 60_000);
export const loginByIp = createLimiter(20, 15 * 60_000);

/**
 * 5 wrong two-factor codes per login per 15 minutes, across every sign-in
 * ticket. Without it, someone who has the password could keep asking for new
 * tickets and guess codes until one works.
 */
export const twoFactorByUser = createLimiter(5, 15 * 60_000);
