import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { secureHeaders } from 'hono/secure-headers';

import { env } from './env.js';
import { onError, onNotFound } from './middleware/error-handler.js';
import { rateLimit } from './middleware/rate-limit.js';
import { authRoute } from './routes/auth.js';
import { ordersRoute } from './routes/orders.js';
import { ORDER_STATUSES, FORWARD_TRANSITIONS, CANCELLABLE_FROM } from './lib/state-machine.js';

/* Registration order matters: hardening and CORS run before anything touches
   the request body (DESIGN.md §9.1). */
const app = new Hono()
  .use('*', secureHeaders())
  .use(
    '*',
    cors({
      // Explicit allow-list, never the wildcard default — we send credentials,
      // and wildcard + credentials is the CVE-2026-54290 footgun (DESIGN.md §14).
      origin: env.CORS_ORIGIN,
      allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'Authorization'],
      credentials: true,
      maxAge: 600,
    }),
  )
  // Quiet during `vitest`, where request logs drown the assertion output.
  .use('*', logger(env.NODE_ENV === 'test' ? () => undefined : console.log))
  .use('*', rateLimit({ limit: 60, windowMs: 60_000, methods: ['POST', 'PATCH', 'DELETE'] }))

  .get('/health', (c) => c.json({ ok: true, service: 'onway-api', env: env.NODE_ENV }, 200))

  /* Self-describing state machine — handy for the frontend and for reviewers. */
  .get('/meta/statuses', (c) =>
    c.json(
      {
        statuses: ORDER_STATUSES,
        forwardTransitions: FORWARD_TRANSITIONS,
        cancellableFrom: CANCELLABLE_FROM,
        note: '`cancelled` is reachable only through DELETE /orders/:id, never through PATCH /orders/:id/status.',
      },
      200,
    ),
  )

  .route('/orders', ordersRoute)
  .route('/auth', authRoute);

app.onError(onError);
app.notFound(onNotFound);

/**
 * The single type the frontend needs. `hc<AppType>(...)` turns this into a
 * fully-typed client with no OpenAPI generation step in between.
 */
export type AppType = typeof app;

export default app;
