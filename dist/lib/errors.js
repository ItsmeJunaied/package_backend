/**
 * Every error the app throws on purpose is an AppError. `app.onError`
 * (src/middleware/error-handler.ts) turns these into the shared envelope:
 *
 *   { "error": { "code": "...", "message": "...", "details": null } }
 *
 * Anything that is NOT an AppError reaching onError is a bug, and is reported
 * as a generic 500 without leaking internals to the client.
 */
export class AppError extends Error {
    code;
    status;
    details;
    constructor(code, message, status, details = null) {
        super(message);
        this.code = code;
        this.status = status;
        this.details = details;
        this.name = new.target.name;
    }
}
export class BadRequestError extends AppError {
    constructor(message = 'Bad request', details = null) {
        super('BAD_REQUEST', message, 400, details);
    }
}
export class UnauthorizedError extends AppError {
    constructor(message = 'Authentication required') {
        super('UNAUTHORIZED', message, 401);
    }
}
export class NotFoundError extends AppError {
    constructor(message = 'Not found') {
        super('NOT_FOUND', message, 404);
    }
}
export class ConflictError extends AppError {
    constructor(message, details = null) {
        super('CONFLICT', message, 409, details);
    }
}
export class RateLimitError extends AppError {
    constructor(message = 'Too many requests') {
        super('RATE_LIMITED', message, 429);
    }
}
//# sourceMappingURL=errors.js.map