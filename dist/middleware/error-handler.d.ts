import type { ErrorHandler, NotFoundHandler } from 'hono';
/**
 * One place where every thrown error becomes a response, so route handlers can
 * stay linear and just `throw new NotFoundError(...)` (DESIGN.md §9.4).
 */
export declare const onError: ErrorHandler;
export declare const onNotFound: NotFoundHandler;
