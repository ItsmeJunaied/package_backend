/**
 * A token bucket held in process memory. Deliberately not Redis-backed: this
 * deployment is a single Render instance, and an in-memory limiter is the right
 * size for it. Behind more than one instance this becomes per-instance rather
 * than global — noted as a "with more time" item in the README.
 */
export declare function rateLimit(options: {
    /** Sustained requests per interval. */
    limit: number;
    /** Refill window, in milliseconds. */
    windowMs: number;
    /** Only apply to these methods; all methods when omitted. */
    methods?: readonly string[];
}): import("hono").MiddlewareHandler<any, string, {}, Response>;
