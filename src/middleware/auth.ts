import { jwt } from 'hono/jwt';

import { env } from '../env.js';
import type { JwtPayload } from '../services/auth.service.js';

export interface AuthEnv {
  Variables: {
    jwtPayload: JwtPayload;
  };
}

/**
 * Hono's own JWT middleware. Applied to a single route (DESIGN.md §11): the
 * brief's bonus asks for protected *status updates*, so reads and order
 * creation stay public rather than adding auth nobody asked for.
 *
 * An invalid or missing token raises an HTTPException, which the shared
 * `onError` handler re-shapes into the standard error envelope.
 */
export const requireStaff = jwt({ secret: env.JWT_SECRET, alg: 'HS256' });
