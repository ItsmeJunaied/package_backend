/**
 * Creates (or resets the password of) the single staff account.
 *
 *   npm run db:staff
 *
 * Split out from `db:seed` on purpose: seeding wipes and rebuilds the demo
 * orders, which is not something you want to do to a deployed database just to
 * add a login. This touches the `staff` table and nothing else, and is safe to
 * re-run — the email is unique, so a second run rotates the hash rather than
 * failing on a duplicate key.
 *
 * There is no sign-up endpoint by design (DESIGN.md §11): the assessment asks
 * for staff-only access, and an open registration route on a public API would
 * undo exactly the thing the JWT middleware is there to enforce. This script is
 * the provisioning path.
 */
import { closeDb, db } from './client.js';
import { staff } from './schema.js';
import { env } from '../env.js';
import { hashPassword } from '../services/auth.service.js';

async function main(): Promise<void> {
  const email = env.SEED_STAFF_EMAIL.toLowerCase();

  const [account] = await db
    .insert(staff)
    .values({
      email,
      name: env.SEED_STAFF_NAME,
      passwordHash: await hashPassword(env.SEED_STAFF_PASSWORD),
    })
    .onConflictDoUpdate({
      target: staff.email,
      set: {
        name: env.SEED_STAFF_NAME,
        passwordHash: await hashPassword(env.SEED_STAFF_PASSWORD),
      },
    })
    .returning();

  if (!account) throw new Error('Upsert returned no row');

  console.log(`[staff] ${account.email} ready (${account.name})`);
  console.log(`[staff] password: ${env.SEED_STAFF_PASSWORD}`);
}

main()
  .then(() => closeDb())
  .then(() => process.exit(0))
  .catch(async (err: unknown) => {
    console.error('[staff] failed:', err);
    await closeDb().catch(() => undefined);
    process.exit(1);
  });
