import { type AuthEnv } from '../middleware/auth.js';
/**
 * All five endpoints chained onto one Hono instance.
 *
 * The chaining is not stylistic: `.post().get().patch()...` on a single
 * instance is what lets Hono accumulate the route map into the exported
 * `AppType`, which the frontend consumes through `hc<AppType>()` with no
 * codegen step (DESIGN.md §9.2–9.3). Scattering `app.post(...)` calls
 * Express-style across the file loses that inference entirely.
 */
export declare const ordersRoute: import("hono/hono-base").HonoBase<AuthEnv, {
    "/": {
        $post: {
            input: {
                json: {
                    customerName: string;
                    pickupAddress: string;
                    dropoffAddress: string;
                    packageWeightKg: unknown;
                    courierName?: string | null | undefined;
                };
            };
            output: {
                error: {
                    code: string;
                    message: string;
                    details: {
                        formErrors: string[];
                        fieldErrors: {};
                    };
                };
            };
            outputFormat: "json";
            status: 400;
        } | {
            input: {
                json: {
                    customerName: string;
                    pickupAddress: string;
                    dropoffAddress: string;
                    packageWeightKg: unknown;
                    courierName?: string | null | undefined;
                };
            };
            output: {
                id: string;
                trackingNumber: string;
                customerName: string;
                pickupAddress: string;
                dropoffAddress: string;
                packageWeightKg: number;
                status: import("../lib/state-machine.js").OrderStatus;
                courierName: string | null;
                deletedAt: string | null;
                createdAt: string;
                updatedAt: string;
            };
            outputFormat: "json";
            status: 201;
        };
    };
} & {
    "/": {
        $get: {
            input: {
                query: {
                    status?: "pending" | "picked_up" | "in_transit" | "out_for_delivery" | "delivered" | "cancelled" | undefined;
                    courierName?: string | undefined;
                    page?: string | string[] | undefined;
                    limit?: string | string[] | undefined;
                    sort?: "createdAt:desc" | "createdAt:asc" | "updatedAt:desc" | "updatedAt:asc" | undefined;
                };
            };
            output: {
                error: {
                    code: string;
                    message: string;
                    details: {
                        formErrors: string[];
                        fieldErrors: {};
                    };
                };
            };
            outputFormat: "json";
            status: 400;
        } | {
            input: {
                query: {
                    status?: "pending" | "picked_up" | "in_transit" | "out_for_delivery" | "delivered" | "cancelled" | undefined;
                    courierName?: string | undefined;
                    page?: string | string[] | undefined;
                    limit?: string | string[] | undefined;
                    sort?: "createdAt:desc" | "createdAt:asc" | "updatedAt:desc" | "updatedAt:asc" | undefined;
                };
            };
            output: {
                data: {
                    id: string;
                    trackingNumber: string;
                    customerName: string;
                    pickupAddress: string;
                    dropoffAddress: string;
                    packageWeightKg: number;
                    status: import("../lib/state-machine.js").OrderStatus;
                    courierName: string | null;
                    deletedAt: string | null;
                    createdAt: string;
                    updatedAt: string;
                }[];
                pagination: {
                    page: number;
                    limit: number;
                    total: number;
                    totalPages: number;
                };
            };
            outputFormat: "json";
            status: 200;
        };
    };
} & {
    "/:id": {
        $get: {
            input: {
                param: {
                    id: string;
                };
            };
            output: {
                error: {
                    code: string;
                    message: string;
                    details: {
                        formErrors: string[];
                        fieldErrors: {};
                    };
                };
            };
            outputFormat: "json";
            status: 400;
        } | {
            input: {
                param: {
                    id: string;
                };
            };
            output: {
                statusHistory: {
                    id: string;
                    status: import("../lib/state-machine.js").OrderStatus;
                    changedAt: string;
                    note: string | null;
                }[];
                id: string;
                trackingNumber: string;
                customerName: string;
                pickupAddress: string;
                dropoffAddress: string;
                packageWeightKg: number;
                status: import("../lib/state-machine.js").OrderStatus;
                courierName: string | null;
                deletedAt: string | null;
                createdAt: string;
                updatedAt: string;
            };
            outputFormat: "json";
            status: 200;
        };
    };
} & {
    "/:id/status": {
        $patch: {
            input: {
                param: {
                    id: string;
                };
            } & {
                json: {
                    status: "picked_up" | "in_transit" | "out_for_delivery" | "delivered";
                    note?: string | undefined;
                };
            };
            output: {
                error: {
                    code: string;
                    message: string;
                    details: {
                        formErrors: string[];
                        fieldErrors: {};
                    };
                };
            };
            outputFormat: "json";
            status: 400;
        } | {
            input: {
                param: {
                    id: string;
                };
            } & {
                json: {
                    status: "picked_up" | "in_transit" | "out_for_delivery" | "delivered";
                    note?: string | undefined;
                };
            };
            output: {
                statusHistory: {
                    id: string;
                    status: import("../lib/state-machine.js").OrderStatus;
                    changedAt: string;
                    note: string | null;
                }[];
                id: string;
                trackingNumber: string;
                customerName: string;
                pickupAddress: string;
                dropoffAddress: string;
                packageWeightKg: number;
                status: import("../lib/state-machine.js").OrderStatus;
                courierName: string | null;
                deletedAt: string | null;
                createdAt: string;
                updatedAt: string;
            };
            outputFormat: "json";
            status: 200;
        } | {
            input: {
                param: {
                    id: string;
                };
            } & {
                json: {
                    status: "picked_up" | "in_transit" | "out_for_delivery" | "delivered";
                    note?: string | undefined;
                };
            };
            output: {
                error: {
                    code: string;
                    message: string;
                    details: {
                        formErrors: string[];
                        fieldErrors: {};
                    };
                };
            };
            outputFormat: "json";
            status: 400;
        };
    };
} & {
    "/:id": {
        $delete: {
            input: {
                param: {
                    id: string;
                };
            };
            output: {
                error: {
                    code: string;
                    message: string;
                    details: {
                        formErrors: string[];
                        fieldErrors: {};
                    };
                };
            };
            outputFormat: "json";
            status: 400;
        } | {
            input: {
                param: {
                    id: string;
                };
            };
            output: {
                statusHistory: {
                    id: string;
                    status: import("../lib/state-machine.js").OrderStatus;
                    changedAt: string;
                    note: string | null;
                }[];
                id: string;
                trackingNumber: string;
                customerName: string;
                pickupAddress: string;
                dropoffAddress: string;
                packageWeightKg: number;
                status: import("../lib/state-machine.js").OrderStatus;
                courierName: string | null;
                deletedAt: string | null;
                createdAt: string;
                updatedAt: string;
            };
            outputFormat: "json";
            status: 200;
        };
    };
}, "/", "/:id">;
export type OrdersRoute = typeof ordersRoute;
