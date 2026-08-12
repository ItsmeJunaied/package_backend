import type { ContentfulStatusCode } from 'hono/utils/http-status';
/**
 * Every error the app throws on purpose is an AppError. `app.onError`
 * (src/middleware/error-handler.ts) turns these into the shared envelope:
 *
 *   { "error": { "code": "...", "message": "...", "details": null } }
 *
 * Anything that is NOT an AppError reaching onError is a bug, and is reported
 * as a generic 500 without leaking internals to the client.
 */
export declare class AppError extends Error {
    readonly code: string;
    readonly status: ContentfulStatusCode;
    readonly details: unknown;
    constructor(code: string, message: string, status: ContentfulStatusCode, details?: unknown);
}
export declare class BadRequestError extends AppError {
    constructor(message?: string, details?: unknown);
}
export declare class UnauthorizedError extends AppError {
    constructor(message?: string);
}
export declare class NotFoundError extends AppError {
    constructor(message?: string);
}
export declare class ConflictError extends AppError {
    constructor(message: string, details?: unknown);
}
export declare class RateLimitError extends AppError {
    constructor(message?: string);
}
