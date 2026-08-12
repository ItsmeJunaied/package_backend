import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { sign } from 'hono/jwt';

import type { DB } from '../db/client.js';
import { staff } from '../db/schema.js';
import { env } from '../env.js';
import { UnauthorizedError } from '../lib/errors.js';

export interface LoginResult {
  token: string;
  expiresAt: string;
  staff: { id: string; email: string; name: string };
}

export interface JwtPayload {
  sub: string;
  email: string;
  name: string;
  exp: number;
  // hono/jwt's JWTPayload is an open record; the index signature keeps this
  // assignable to it without casting at every call site.
  [claim: string]: unknown;
}

export async function login(db: DB, email: string, password: string): Promise<LoginResult> {
  const account = await db.query.staff.findFirst({
    where: eq(staff.email, email.toLowerCase()),
  });

  // Same error and roughly the same work either way — an unknown email and a
  // wrong password must not be distinguishable to the caller.
  if (!account) {
    await bcrypt.compare(password, '$2b$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvali');
    throw new UnauthorizedError('Invalid credentials');
  }

  if (!(await bcrypt.compare(password, account.passwordHash))) {
    throw new UnauthorizedError('Invalid credentials');
  }

  const exp = Math.floor(Date.now() / 1000) + env.JWT_EXPIRES_IN_SECONDS;
  const payload: JwtPayload = { sub: account.id, email: account.email, name: account.name, exp };
  const token = await sign(payload, env.JWT_SECRET);

  return {
    token,
    expiresAt: new Date(exp * 1000).toISOString(),
    staff: { id: account.id, email: account.email, name: account.name },
  };
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}
