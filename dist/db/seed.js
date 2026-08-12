/**
 * Seeds a demo staff account and eight orders spread across the pipeline,
 * each with a coherent status history so the timeline view has something real
 * to render.
 *
 *   npm run db:seed
 *
 * Idempotent: existing seed rows are removed first, so it is safe to re-run.
 */
import { eq, inArray, like } from 'drizzle-orm';
import { closeDb, db } from './client.js';
import { orders, staff, statusHistory } from './schema.js';
import { env } from '../env.js';
import { PIPELINE } from '../lib/state-machine.js';
import { generateTrackingNumber } from '../lib/tracking.js';
import { hashPassword } from '../services/auth.service.js';
const SEED_ORDERS = [
    {
        customerName: 'Farhana Rahman',
        pickupAddress: 'Onway Hub 3, Tejgaon Industrial Area, Dhaka 1208',
        dropoffAddress: 'House 42, Road 11, Banani, Dhaka 1213',
        packageWeightKg: 2.5,
        courierName: 'Imran Kabir',
        status: 'pending',
    },
    {
        customerName: 'Tanvir Ahmed',
        pickupAddress: 'Onway Hub 1, Mohakhali DOHS, Dhaka 1206',
        dropoffAddress: 'Flat 5B, Green Road, Dhanmondi, Dhaka 1205',
        packageWeightKg: 0.75,
        courierName: 'Imran Kabir',
        status: 'picked_up',
    },
    {
        customerName: 'Nusrat Jahan',
        pickupAddress: 'Onway Hub 3, Tejgaon Industrial Area, Dhaka 1208',
        dropoffAddress: 'Plot 7, Sector 4, Uttara, Dhaka 1230',
        packageWeightKg: 12.4,
        courierName: 'Shakib Hasan',
        status: 'in_transit',
    },
    {
        customerName: 'Arif Hossain',
        pickupAddress: 'Onway Hub 2, Agrabad C/A, Chattogram 4100',
        dropoffAddress: 'Bay Shopping Complex, GEC Circle, Chattogram 4000',
        packageWeightKg: 5.0,
        courierName: 'Shakib Hasan',
        status: 'out_for_delivery',
    },
    {
        customerName: 'Mehjabin Chowdhury',
        pickupAddress: 'Onway Hub 1, Mohakhali DOHS, Dhaka 1206',
        dropoffAddress: 'Level 6, Bashundhara City, Panthapath, Dhaka 1215',
        packageWeightKg: 1.2,
        courierName: 'Rumana Akter',
        status: 'delivered',
    },
    {
        customerName: 'Sabbir Khan',
        pickupAddress: 'Onway Hub 4, Zindabazar, Sylhet 3100',
        dropoffAddress: 'Shahjalal Upashahar, Block C, Sylhet 3100',
        packageWeightKg: 8.85,
        courierName: 'Rumana Akter',
        status: 'delivered',
    },
    {
        customerName: 'Priya Das',
        pickupAddress: 'Onway Hub 3, Tejgaon Industrial Area, Dhaka 1208',
        dropoffAddress: 'Ashulia Model Town, Savar, Dhaka 1341',
        packageWeightKg: 3.3,
        courierName: 'Imran Kabir',
        status: 'cancelled',
        cancelledAfter: 'pending',
    },
    {
        customerName: 'Rezaul Karim',
        pickupAddress: 'Onway Hub 2, Agrabad C/A, Chattogram 4100',
        dropoffAddress: 'Khulshi Town Centre, Chattogram 4225',
        packageWeightKg: 21.0,
        courierName: 'Shakib Hasan',
        status: 'cancelled',
        cancelledAfter: 'in_transit',
    },
];
/** Walks `pending -> ... -> target`, spacing entries a few hours apart. */
function buildHistory(upTo, createdAt) {
    const reached = PIPELINE.slice(0, PIPELINE.indexOf(upTo) + 1);
    return reached.map((status, i) => ({
        status,
        changedAt: new Date(createdAt.getTime() + i * 3 * 60 * 60 * 1000),
        note: i === 0 ? 'Order created' : null,
    }));
}
async function main() {
    console.log('[seed] clearing previous seed data');
    const previous = await db
        .select({ id: orders.id })
        .from(orders)
        .where(like(orders.trackingNumber, 'ONW-%'));
    if (previous.length > 0) {
        // status_history rows go with them via ON DELETE CASCADE.
        await db.delete(orders).where(inArray(orders.id, previous.map((o) => o.id)));
        console.log(`[seed] removed ${previous.length} existing order(s)`);
    }
    console.log('[seed] creating demo staff account');
    await db.delete(staff).where(eq(staff.email, env.SEED_STAFF_EMAIL.toLowerCase()));
    await db.insert(staff).values({
        email: env.SEED_STAFF_EMAIL.toLowerCase(),
        name: 'Ops Dispatcher',
        passwordHash: await hashPassword(env.SEED_STAFF_PASSWORD),
    });
    console.log(`[seed] inserting ${SEED_ORDERS.length} orders`);
    for (const [i, seed] of SEED_ORDERS.entries()) {
        // Stagger creation times so the default `createdAt:desc` sort is meaningful.
        const createdAt = new Date(Date.now() - (SEED_ORDERS.length - i) * 26 * 60 * 60 * 1000);
        const isCancelled = seed.status === 'cancelled';
        const reachedBeforeCancel = seed.cancelledAfter ?? 'pending';
        const history = buildHistory(isCancelled ? reachedBeforeCancel : seed.status, createdAt);
        const lastEntry = history[history.length - 1];
        const cancelledAt = new Date((lastEntry?.changedAt ?? createdAt).getTime() + 90 * 60 * 1000);
        await db.transaction(async (tx) => {
            const [order] = await tx
                .insert(orders)
                .values({
                trackingNumber: generateTrackingNumber(),
                customerName: seed.customerName,
                pickupAddress: seed.pickupAddress,
                dropoffAddress: seed.dropoffAddress,
                packageWeightKg: seed.packageWeightKg,
                courierName: seed.courierName,
                status: seed.status,
                createdAt,
                updatedAt: isCancelled ? cancelledAt : (lastEntry?.changedAt ?? createdAt),
                deletedAt: isCancelled ? cancelledAt : null,
            })
                .returning();
            if (!order)
                throw new Error('Seed insert returned no row');
            await tx.insert(statusHistory).values(history.map((h) => ({
                orderId: order.id,
                status: h.status,
                changedAt: h.changedAt,
                note: h.note,
            })));
            if (isCancelled) {
                await tx.insert(statusHistory).values({
                    orderId: order.id,
                    status: 'cancelled',
                    changedAt: cancelledAt,
                    note: 'Cancelled by staff — customer requested',
                });
            }
            console.log(`  ${order.trackingNumber}  ${seed.status.padEnd(17)} ${seed.customerName}`);
        });
    }
    console.log('\n[seed] done');
    console.log(`[seed] staff login: ${env.SEED_STAFF_EMAIL} / ${env.SEED_STAFF_PASSWORD}`);
}
main()
    .then(() => closeDb())
    .then(() => process.exit(0))
    .catch(async (err) => {
    console.error('[seed] failed:', err);
    await closeDb().catch(() => undefined);
    process.exit(1);
});
//# sourceMappingURL=seed.js.map