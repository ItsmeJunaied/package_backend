import { Hono } from 'hono';

import { db } from '../db/client.js';
import {
  idParamSchema,
  insertOrderSchema,
  listOrdersQuerySchema,
  statsQuerySchema,
  updateStatusSchema,
} from '../db/schema.js';
import { validate } from '../lib/validation.js';
import { requireStaff, type AuthEnv } from '../middleware/auth.js';
import * as orderService from '../services/order.service.js';

/**
 * All order endpoints chained onto one Hono instance.
 *
 * The chaining is not stylistic: `.post().get().patch()...` on a single
 * instance is what lets Hono accumulate the route map into the exported
 * `AppType`, which the frontend consumes through `hc<AppType>()` with no
 * codegen step (DESIGN.md §9.2–9.3). Scattering `app.post(...)` calls
 * Express-style across the file loses that inference entirely.
 *
 * `requireStaff` is mounted once here rather than repeated per route. Every
 * order endpoint — reads included — needs a valid staff token; this is an
 * internal ops console, not a public tracking page, and the frontend is gated
 * behind the same sign-in. `/health`, `/meta/statuses` and `/auth/login` stay
 * open so the deployment can be smoke-tested without a credential.
 */
export const ordersRoute = new Hono<AuthEnv>()
  .use('*', requireStaff)

  /* POST /orders — create. Status is server-assigned; clients cannot set it. */
  .post('/', validate('json', insertOrderSchema), async (c) => {
    const input = c.req.valid('json');
    const created = await orderService.create(db, input);
    return c.json(created, 201);
  })

  /* GET /orders — paginated list with an optional status filter. */
  .get('/', validate('query', listOrdersQuerySchema), async (c) => {
    const query = c.req.valid('query');
    return c.json(await orderService.list(db, query), 200);
  })

  /*
   * GET /orders/stats — dashboard aggregates.
   *
   * Registered before `/:id`. Hono matches in registration order, so the other
   * way round this path would be swallowed by the param route and rejected as
   * a non-UUID id.
   */
  .get('/stats', validate('query', statsQuerySchema), async (c) => {
    const { days } = c.req.valid('query');
    return c.json(await orderService.stats(db, days), 200);
  })

  /* GET /orders/:id — order plus full status history. */
  .get('/:id', validate('param', idParamSchema), async (c) => {
    const { id } = c.req.valid('param');
    return c.json(await orderService.getWithHistory(db, id), 200);
  })

  /* PATCH /orders/:id/status — the only forward mover. */
  .patch(
    '/:id/status',
    validate('param', idParamSchema),
    validate('json', updateStatusSchema),
    async (c) => {
      const { id } = c.req.valid('param');
      const { status, note } = c.req.valid('json');
      const actor = c.get('jwtPayload');
      const updated = await orderService.transitionStatus(
        db,
        id,
        status,
        note ?? `Updated by ${actor.name}`,
      );
      return c.json(updated, 200);
    },
  )

  /* DELETE /orders/:id — soft delete + cancel, the only way to reach `cancelled`. */
  .delete('/:id', validate('param', idParamSchema), async (c) => {
    const { id } = c.req.valid('param');
    const actor = c.get('jwtPayload');
    return c.json(await orderService.cancel(db, id, `Cancelled by ${actor.name}`), 200);
  });

export type OrdersRoute = typeof ordersRoute;
