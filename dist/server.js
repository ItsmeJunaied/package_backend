import { serve } from '@hono/node-server';
import app from './index.js';
import { closeDb } from './db/client.js';
import { env } from './env.js';
const server = serve({ fetch: app.fetch, port: env.PORT }, (info) => {
    console.log(`[onway-api] listening on http://localhost:${info.port} (${env.NODE_ENV})`);
    console.log(`[onway-api] CORS origins: ${env.CORS_ORIGIN.join(', ')}`);
});
async function shutdown(signal) {
    console.log(`[onway-api] ${signal} received, shutting down`);
    server.close(() => void 0);
    await closeDb();
    process.exit(0);
}
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
//# sourceMappingURL=server.js.map