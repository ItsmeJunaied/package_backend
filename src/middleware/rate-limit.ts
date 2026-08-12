import { createMiddleware } from 'hono/factory';

import { RateLimitError } from '../lib/errors.js';

interface Bucket {
  tokens: number;
  updatedAt: number;
}

/**
 * A token bucket held in process memory. Deliberately not Redis-backed: this
 * deployment is a single Render instance, and an in-memory limiter is the right
 * size for it. Behind more than one instance this becomes per-instance rather
 * than global — noted as a "with more time" item in the README.
 */
export function rateLimit(options: {
  /** Sustained requests per interval. */
  limit: number;
  /** Refill window, in milliseconds. */
  windowMs: number;
  /** Only apply to these methods; all methods when omitted. */
  methods?: readonly string[];
}) {
  const { limit, windowMs, methods } = options;
  const buckets = new Map<string, Bucket>();
  const refillPerMs = limit / windowMs;

  // Keep the map from growing without bound on a long-lived process.
  const sweep = setInterval(() => {
    const cutoff = Date.now() - windowMs * 2;
    for (const [key, bucket] of buckets) {
      if (bucket.updatedAt < cutoff) buckets.delete(key);
    }
  }, windowMs).unref?.();
  void sweep;

  return createMiddleware(async (c, next) => {
    if (methods && !methods.includes(c.req.method)) return next();

    const key =
      c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ??
      c.req.header('cf-connecting-ip') ??
      'unknown';

    const now = Date.now();
    const bucket = buckets.get(key) ?? { tokens: limit, updatedAt: now };
    bucket.tokens = Math.min(limit, bucket.tokens + (now - bucket.updatedAt) * refillPerMs);
    bucket.updatedAt = now;

    if (bucket.tokens < 1) {
      buckets.set(key, bucket);
      c.header('Retry-After', String(Math.ceil(windowMs / 1000)));
      throw new RateLimitError(
        `Rate limit exceeded — max ${limit} write requests per ${Math.round(windowMs / 1000)}s`,
      );
    }

    bucket.tokens -= 1;
    buckets.set(key, bucket);

    c.header('X-RateLimit-Limit', String(limit));
    c.header('X-RateLimit-Remaining', String(Math.floor(bucket.tokens)));

    await next();
  });
}
