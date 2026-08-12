import { config as loadDotenv } from 'dotenv';
import { z } from 'zod';
// Render/Vercel/Docker inject real env vars; .env is only for local development.
loadDotenv();
const envSchema = z.object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
    /**
     * Comma-separated list of allowed browser origins. Never a wildcard — we send
     * `credentials: true`, and wildcard + credentials is exactly the CORS
     * misconfiguration patched in CVE-2026-54290 (DESIGN.md §14).
     */
    CORS_ORIGIN: z
        .string()
        .default('http://localhost:5173')
        .transform((v) => v
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)),
    JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
    JWT_EXPIRES_IN_SECONDS: z.coerce.number().int().positive().default(60 * 60 * 8),
    /** Demo staff account created by `npm run db:seed`. */
    SEED_STAFF_EMAIL: z.string().email().default('dispatcher@onway.test'),
    SEED_STAFF_PASSWORD: z.string().min(8).default('onway-demo-2026'),
});
const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
    const issues = parsed.error.issues
        .map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`)
        .join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
}
export const env = parsed.data;
//# sourceMappingURL=env.js.map