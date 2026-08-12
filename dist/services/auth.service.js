import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { sign } from 'hono/jwt';
import { staff } from '../db/schema.js';
import { env } from '../env.js';
import { UnauthorizedError } from '../lib/errors.js';
export async function login(db, email, password) {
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
    const payload = { sub: account.id, email: account.email, name: account.name, exp };
    const token = await sign(payload, env.JWT_SECRET);
    return {
        token,
        expiresAt: new Date(exp * 1000).toISOString(),
        staff: { id: account.id, email: account.email, name: account.name },
    };
}
export async function hashPassword(plain) {
    return bcrypt.hash(plain, 10);
}
//# sourceMappingURL=auth.service.js.map