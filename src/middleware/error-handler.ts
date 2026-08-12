import type { ErrorHandler, NotFoundHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';

import { env } from '../env.js';
import { AppError } from '../lib/errors.js';

/**
 * One place where every thrown error becomes a response, so route handlers can
 * stay linear and just `throw new NotFoundError(...)` (DESIGN.md §9.4).
 */
export const onError: ErrorHandler = (err, c) => {
  if (err instanceof AppError) {
    return c.json(
      { error: { code: err.code, message: err.message, details: err.details } },
      err.status,
    );
  }

  // hono/jwt raises HTTPException for missing/expired/invalid tokens. Re-shape
  // it into our envelope instead of letting Hono's plain-text default through.
  if (err instanceof HTTPException) {
    const code =
      err.status === 401
        ? 'UNAUTHORIZED'
        : err.status === 403
          ? 'FORBIDDEN'
          : err.status === 400
            ? 'BAD_REQUEST'
            : 'HTTP_ERROR';
    return c.json(
      {
        error: {
          code,
          message: err.status === 401 ? 'Authentication required' : err.message,
          details: null,
        },
      },
      err.status,
    );
  }

  // Anything reaching here is unexpected — log it, but never leak it.
  console.error('[unhandled]', err);
  return c.json(
    {
      error: {
        code: 'INTERNAL',
        message: 'Internal Server Error',
        details: env.NODE_ENV === 'development' ? String(err) : null,
      },
    },
    500,
  );
};

export const onNotFound: NotFoundHandler = (c) =>
  c.json(
    {
      error: {
        code: 'NOT_FOUND',
        message: `No route matches ${c.req.method} ${new URL(c.req.url).pathname}`,
        details: null,
      },
    },
    404,
  );
