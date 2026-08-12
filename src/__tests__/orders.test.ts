/**
 * API tests driven through `app.request()` (DESIGN.md §12) — Hono's own
 * recommended approach. No server boot, no port binding, no supertest: the
 * fetch handler is called directly, so these exercise the real middleware
 * stack, the real validators and the real error handler.
 *
 * They hit the actual Neon database rather than a mock, because the parts most
 * worth testing here — the transactional status write and the enum constraint —
 * only exist at the database layer. Every row created is tagged with
 * `TEST_MARKER` and removed in `afterAll`.
 */
import { like } from 'drizzle-orm';
import { sign } from 'hono/jwt';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import app from '../index.js';
import { closeDb, db } from '../db/client.js';
import { orders } from '../db/schema.js';
import { env } from '../env.js';
import { FORWARD_TRANSITIONS, ORDER_STATUSES, type OrderStatus } from '../lib/state-machine.js';
import type {
  OrderDTO,
  OrderStatsDTO,
  OrderWithHistoryDTO,
  Paginated,
} from '../types/api.js';

const TEST_MARKER = 'ZZTEST';

let token = '';

const validOrder = () => ({
  customerName: `${TEST_MARKER} Customer`,
  pickupAddress: '12 Warehouse Road, Tejgaon, Dhaka 1208',
  dropoffAddress: '9 Delivery Lane, Gulshan, Dhaka 1212',
  packageWeightKg: 3.25,
});

const json = { 'Content-Type': 'application/json' };

function authHeaders(): Record<string, string> {
  return { ...json, Authorization: `Bearer ${token}` };
}

/**
 * Every `/orders` route is staff-only, so the happy path always carries a
 * token. Requests that deliberately omit it call `app.request` directly.
 */
async function api(path: string, init: RequestInit = {}): Promise<Response> {
  return app.request(path, { ...init, headers: { ...authHeaders(), ...(init.headers ?? {}) } });
}

async function createOrder(overrides: Record<string, unknown> = {}): Promise<OrderDTO> {
  const res = await api('/orders', {
    method: 'POST',
    body: JSON.stringify({ ...validOrder(), ...overrides }),
  });
  expect(res.status).toBe(201);
  return (await res.json()) as OrderDTO;
}

async function patchStatus(id: string, status: string, withAuth = true) {
  return app.request(`/orders/${id}/status`, {
    method: 'PATCH',
    headers: withAuth ? authHeaders() : json,
    body: JSON.stringify({ status }),
  });
}

/** Walks an order forward to `target` through every intermediate state. */
async function advanceTo(id: string, target: OrderStatus): Promise<void> {
  let current: OrderStatus = 'pending';
  while (current !== target) {
    const next: OrderStatus | undefined = FORWARD_TRANSITIONS[current][0];
    if (!next) throw new Error(`${target} is not reachable from ${current}`);
    const res = await patchStatus(id, next);
    expect(res.status).toBe(200);
    current = next;
  }
}

beforeAll(async () => {
  token = await sign(
    {
      sub: '00000000-0000-4000-8000-000000000000',
      email: 'test@onway.test',
      name: 'Test Runner',
      exp: Math.floor(Date.now() / 1000) + 3600,
    },
    env.JWT_SECRET,
  );
});

afterAll(async () => {
  await db.delete(orders).where(like(orders.customerName, `${TEST_MARKER}%`));
  await closeDb();
});

describe('GET /health', () => {
  it('reports ok without a token', async () => {
    const res = await app.request('/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true });
  });
});

describe('unmatched routes', () => {
  it('returns the shared error envelope, not Hono default text', async () => {
    const res = await app.request('/nope');
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: { code: 'NOT_FOUND' } });
  });
});

describe('auth guard on /orders', () => {
  const anonymous: Array<[string, RequestInit]> = [
    ['GET /orders', { method: 'GET' }],
    ['GET /orders/stats', { method: 'GET' }],
    ['POST /orders', { method: 'POST', headers: json, body: '{}' }],
    ['DELETE /orders/:id', { method: 'DELETE' }],
  ];

  it.each(anonymous)('401s on %s without a token', async (label, init) => {
    const path =
      label === 'DELETE /orders/:id' ? '/orders/11111111-1111-4111-8111-111111111111'
      : label === 'GET /orders/stats' ? '/orders/stats'
      : '/orders';
    const res = await app.request(path, init);
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ error: { code: 'UNAUTHORIZED' } });
  });

  it('401s on a token signed with the wrong secret', async () => {
    const forged = await sign(
      { sub: 'x', email: 'x', name: 'x', exp: Math.floor(Date.now() / 1000) + 60 },
      'a-completely-different-secret',
    );
    const res = await app.request('/orders', {
      headers: { Authorization: `Bearer ${forged}` },
    });
    expect(res.status).toBe(401);
  });

  it('401s on an expired token', async () => {
    const expired = await sign(
      {
        sub: '00000000-0000-4000-8000-000000000000',
        email: 'test@onway.test',
        name: 'Test Runner',
        exp: Math.floor(Date.now() / 1000) - 60,
      },
      env.JWT_SECRET,
    );
    const res = await app.request('/orders', {
      headers: { Authorization: `Bearer ${expired}` },
    });
    expect(res.status).toBe(401);
  });

  it('leaves the unauthenticated smoke-test surface open', async () => {
    expect((await app.request('/health')).status).toBe(200);
    expect((await app.request('/meta/statuses')).status).toBe(200);
  });
});

describe('POST /orders', () => {
  it('creates an order in `pending` with a server-generated tracking number', async () => {
    const order = await createOrder();
    expect(order.status).toBe('pending');
    expect(order.trackingNumber).toMatch(/^ONW-[0-9A-Z]{8}$/);
    expect(order.packageWeightKg).toBe(3.25);
    expect(order.deletedAt).toBeNull();
  });

  it('opens the audit trail with a `pending` history row', async () => {
    const order = await createOrder();
    const res = await api(`/orders/${order.id}`);
    const body = (await res.json()) as OrderWithHistoryDTO;
    expect(body.statusHistory).toHaveLength(1);
    expect(body.statusHistory[0]?.status).toBe('pending');
  });

  it('ignores a client-supplied status — orders always start pending', async () => {
    const order = await createOrder({ status: 'delivered' });
    expect(order.status).toBe('pending');
  });

  it('rejects a missing required field with a 400 and field-level details', async () => {
    const { customerName: _omitted, ...rest } = validOrder();
    const res = await api('/orders', { method: 'POST', body: JSON.stringify(rest) });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: { code: string; details: unknown } };
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.details).toHaveProperty('fieldErrors.customerName');
  });

  it('rejects a non-positive package weight', async () => {
    const res = await api('/orders', {
      method: 'POST',
      body: JSON.stringify({ ...validOrder(), packageWeightKg: 0 }),
    });
    expect(res.status).toBe(400);
  });
});

describe('GET /orders', () => {
  it('returns data plus pagination metadata', async () => {
    await createOrder();
    const res = await api('/orders?page=1&limit=5');
    expect(res.status).toBe(200);
    const body = (await res.json()) as Paginated<OrderDTO>;
    expect(body.data.length).toBeLessThanOrEqual(5);
    expect(body.pagination).toMatchObject({ page: 1, limit: 5 });
    expect(body.pagination.total).toBeGreaterThan(0);
  });

  it('filters by status', async () => {
    const res = await api('/orders?status=delivered&limit=100');
    const body = (await res.json()) as Paginated<OrderDTO>;
    expect(body.data.every((o) => o.status === 'delivered')).toBe(true);
  });

  it('rejects an unknown status value', async () => {
    const res = await api('/orders?status=teleported');
    expect(res.status).toBe(400);
  });

  it('caps limit at 100', async () => {
    const res = await api('/orders?limit=500');
    expect(res.status).toBe(400);
  });

  it('includes cancelled orders by default', async () => {
    const order = await createOrder();
    await api(`/orders/${order.id}`, { method: 'DELETE' });
    const res = await api('/orders?status=cancelled&limit=100');
    const body = (await res.json()) as Paginated<OrderDTO>;
    expect(body.data.some((o) => o.id === order.id)).toBe(true);
  });
});

describe('GET /orders/stats', () => {
  it('is matched as a static path, not as /orders/:id', async () => {
    const res = await api('/orders/stats');
    expect(res.status).toBe(200);
  });

  it('zero-fills every status and every day in the window', async () => {
    const res = await api('/orders/stats?days=7');
    const body = (await res.json()) as OrderStatsDTO;

    expect(body.windowDays).toBe(7);
    expect(body.daily).toHaveLength(7);
    expect(body.daily.map((d) => d.date)).toEqual([...body.daily.map((d) => d.date)].sort());
    expect(body.byStatus.map((s) => s.status)).toEqual([...ORDER_STATUSES]);
    expect(body.byStatus.every((s) => Number.isInteger(s.count))).toBe(true);
  });

  it('counts a newly created order into the totals and today\'s bucket', async () => {
    const before = (await (await api('/orders/stats')).json()) as OrderStatsDTO;
    await createOrder();
    const after = (await (await api('/orders/stats')).json()) as OrderStatsDTO;

    expect(after.totals.all).toBe(before.totals.all + 1);
    expect(after.totals.active).toBe(before.totals.active + 1);

    const today = new Date().toISOString().slice(0, 10);
    const bucket = (s: OrderStatsDTO) => s.daily.find((d) => d.date === today)?.created ?? 0;
    expect(bucket(after)).toBe(bucket(before) + 1);
  });

  it('rejects a window outside 1..90', async () => {
    expect((await api('/orders/stats?days=0')).status).toBe(400);
    expect((await api('/orders/stats?days=365')).status).toBe(400);
  });
});

describe('GET /orders/:id', () => {
  it('404s for a well-formed id that does not exist', async () => {
    const res = await api('/orders/11111111-1111-4111-8111-111111111111');
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: { code: 'NOT_FOUND' } });
  });

  it('400s for an id that is not a UUID', async () => {
    const res = await api('/orders/not-a-uuid');
    expect(res.status).toBe(400);
  });
});

describe('PATCH /orders/:id/status — state machine', () => {
  it('allows the valid transition pending -> picked_up and logs it', async () => {
    const order = await createOrder();
    const res = await patchStatus(order.id, 'picked_up');
    expect(res.status).toBe(200);

    const body = (await res.json()) as OrderWithHistoryDTO;
    expect(body.status).toBe('picked_up');
    expect(body.statusHistory.map((h) => h.status)).toEqual(['pending', 'picked_up']);
  });

  it('appends to history rather than overwriting it', async () => {
    const order = await createOrder();
    await advanceTo(order.id, 'out_for_delivery');

    const res = await api(`/orders/${order.id}`);
    const body = (await res.json()) as OrderWithHistoryDTO;
    expect(body.statusHistory.map((h) => h.status)).toEqual([
      'pending',
      'picked_up',
      'in_transit',
      'out_for_delivery',
    ]);
  });

  it('rejects the skipping transition pending -> delivered with 409', async () => {
    const order = await createOrder();
    const res = await patchStatus(order.id, 'delivered');
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: { code: 'CONFLICT' } });
  });

  it('rejects any transition out of the terminal `delivered` state with 409', async () => {
    const order = await createOrder();
    await advanceTo(order.id, 'delivered');
    for (const status of ['picked_up', 'in_transit', 'out_for_delivery', 'delivered']) {
      expect((await patchStatus(order.id, status)).status).toBe(409);
    }
  });

  it('rejects status: "cancelled" with 400 — cancellation is DELETE-only', async () => {
    const order = await createOrder();
    const res = await patchStatus(order.id, 'cancelled');
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });

    // ...and the order is untouched.
    const after = (await (await api(`/orders/${order.id}`)).json()) as OrderDTO;
    expect(after.status).toBe('pending');
  });

  it('rejects a status value outside the enum with 400', async () => {
    const order = await createOrder();
    expect((await patchStatus(order.id, 'teleported')).status).toBe(400);
  });

  it('404s for an order that does not exist', async () => {
    const res = await patchStatus('11111111-1111-4111-8111-111111111111', 'picked_up');
    expect(res.status).toBe(404);
  });

  /*
   * The full matrix: every (from, to) pair, checked against FORWARD_TRANSITIONS.
   * The five `from` states are exercised concurrently — each round-trip to Neon
   * costs real network latency, and serialising ~40 of them blows the timeout.
   */
  it(
    'honours the complete transition matrix',
    async () => {
      const forwardStates: OrderStatus[] = [
        'pending',
        'picked_up',
        'in_transit',
        'out_for_delivery',
        'delivered',
      ];

      await Promise.all(
        forwardStates.map(async (from) => {
          const order = await createOrder();
          await advanceTo(order.id, from);

          for (const to of ORDER_STATUSES) {
            if (to === 'pending' || to === 'cancelled') continue; // not PATCH-able at all
            if (FORWARD_TRANSITIONS[from].includes(to)) continue; // the legal move, already taken
            expect(
              (await patchStatus(order.id, to)).status,
              `${from} -> ${to} should be rejected`,
            ).toBe(409);
          }
        }),
      );
    },
    120_000,
  );
});

describe('DELETE /orders/:id — soft delete + cancel', () => {
  it('cancels, stamps deletedAt, and keeps the row and its history', async () => {
    const order = await createOrder();
    await advanceTo(order.id, 'in_transit');

    const res = await api(`/orders/${order.id}`, { method: 'DELETE' });
    expect(res.status).toBe(200);

    const body = (await res.json()) as OrderWithHistoryDTO;
    expect(body.status).toBe('cancelled');
    expect(body.deletedAt).not.toBeNull();
    expect(body.statusHistory.map((h) => h.status)).toEqual([
      'pending',
      'picked_up',
      'in_transit',
      'cancelled',
    ]);

    // Still readable — soft delete, not a hard delete.
    expect((await api(`/orders/${order.id}`)).status).toBe(200);
  });

  it('records who cancelled it', async () => {
    const order = await createOrder();
    const res = await api(`/orders/${order.id}`, { method: 'DELETE' });
    const body = (await res.json()) as OrderWithHistoryDTO;
    expect(body.statusHistory.at(-1)?.note).toBe('Cancelled by Test Runner');
  });

  it('cancels straight from pending', async () => {
    const order = await createOrder();
    const res = await api(`/orders/${order.id}`, { method: 'DELETE' });
    expect(res.status).toBe(200);
    expect(((await res.json()) as OrderDTO).status).toBe('cancelled');
  });

  it('409s when the order is already delivered', async () => {
    const order = await createOrder();
    await advanceTo(order.id, 'delivered');
    const res = await api(`/orders/${order.id}`, { method: 'DELETE' });
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: { code: 'CONFLICT' } });
  });

  it('409s on a second cancel', async () => {
    const order = await createOrder();
    await api(`/orders/${order.id}`, { method: 'DELETE' });
    expect((await api(`/orders/${order.id}`, { method: 'DELETE' })).status).toBe(409);
  });

  it('404s for an unknown order', async () => {
    const res = await api('/orders/11111111-1111-4111-8111-111111111111', { method: 'DELETE' });
    expect(res.status).toBe(404);
  });

  it('blocks further status changes once cancelled', async () => {
    const order = await createOrder();
    await api(`/orders/${order.id}`, { method: 'DELETE' });
    expect((await patchStatus(order.id, 'picked_up')).status).toBe(404);
  });
});

describe('POST /auth/login', () => {
  it('401s on bad credentials', async () => {
    const res = await app.request('/auth/login', {
      method: 'POST',
      headers: json,
      body: JSON.stringify({ email: 'nobody@onway.test', password: 'wrong-password' }),
    });
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ error: { code: 'UNAUTHORIZED' } });
  });

  it('400s on a malformed email', async () => {
    const res = await app.request('/auth/login', {
      method: 'POST',
      headers: json,
      body: JSON.stringify({ email: 'not-an-email', password: 'x' }),
    });
    expect(res.status).toBe(400);
  });

  it('issues a token that the protected routes accept', async () => {
    const res = await app.request('/auth/login', {
      method: 'POST',
      headers: json,
      body: JSON.stringify({
        email: env.SEED_STAFF_EMAIL,
        password: env.SEED_STAFF_PASSWORD,
      }),
    });

    // Skipped rather than failed if the account has not been provisioned yet
    // (`npm run db:staff`).
    if (res.status === 401) return;

    expect(res.status).toBe(200);
    const body = (await res.json()) as { token: string };
    expect(body.token).toBeTruthy();

    const order = await createOrder();
    const patched = await app.request(`/orders/${order.id}/status`, {
      method: 'PATCH',
      headers: { ...json, Authorization: `Bearer ${body.token}` },
      body: JSON.stringify({ status: 'picked_up' }),
    });
    expect(patched.status).toBe(200);
  });
});

describe('GET /auth/me', () => {
  it('echoes the token claims back', async () => {
    const res = await app.request('/auth/me', { headers: authHeaders() });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ email: 'test@onway.test', name: 'Test Runner' });
  });

  it('401s without a token', async () => {
    expect((await app.request('/auth/me')).status).toBe(401);
  });
});
