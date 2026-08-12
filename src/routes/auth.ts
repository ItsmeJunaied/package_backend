import { Hono } from 'hono';

import { db } from '../db/client.js';
import { loginSchema } from '../db/schema.js';
import { validate } from '../lib/validation.js';
import { requireStaff, type AuthEnv } from '../middleware/auth.js';
import * as authService from '../services/auth.service.js';

export const authRoute = new Hono<AuthEnv>()
  .post('/login', validate('json', loginSchema), async (c) => {
    const { email, password } = c.req.valid('json');
    return c.json(await authService.login(db, email, password), 200);
  })
  /* Lets the frontend confirm a stored token is still valid on boot. */
  .get('/me', requireStaff, (c) => {
    const { sub, email, name, exp } = c.get('jwtPayload');
    return c.json({ id: sub, email, name, expiresAt: new Date(exp * 1000).toISOString() }, 200);
  });

export type AuthRoute = typeof authRoute;
