declare const app: import("hono/hono-base").HonoBase<{}, ({
    "/health": {
        $get: {
            input: {};
            output: {
                ok: true;
                service: string;
                env: "development" | "test" | "production";
            };
            outputFormat: "json";
            status: 200;
        };
    };
} & {
    "/meta/statuses": {
        $get: {
            input: {};
            output: {
                statuses: readonly ["pending", "picked_up", "in_transit", "out_for_delivery", "delivered", "cancelled"];
                forwardTransitions: {
                    pending: readonly ("pending" | "picked_up" | "in_transit" | "out_for_delivery" | "delivered" | "cancelled")[];
                    picked_up: readonly ("pending" | "picked_up" | "in_transit" | "out_for_delivery" | "delivered" | "cancelled")[];
                    in_transit: readonly ("pending" | "picked_up" | "in_transit" | "out_for_delivery" | "delivered" | "cancelled")[];
                    out_for_delivery: readonly ("pending" | "picked_up" | "in_transit" | "out_for_delivery" | "delivered" | "cancelled")[];
                    delivered: readonly ("pending" | "picked_up" | "in_transit" | "out_for_delivery" | "delivered" | "cancelled")[];
                    cancelled: readonly ("pending" | "picked_up" | "in_transit" | "out_for_delivery" | "delivered" | "cancelled")[];
                };
                cancellableFrom: readonly ("pending" | "picked_up" | "in_transit" | "out_for_delivery" | "delivered" | "cancelled")[];
                note: string;
            };
            outputFormat: "json";
            status: 200;
        };
    };
}) | import("hono/types").MergeSchemaPath<{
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
                status: import("./lib/state-machine.js").OrderStatus;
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
                    status: import("./lib/state-machine.js").OrderStatus;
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
                    status: import("./lib/state-machine.js").OrderStatus;
                    changedAt: string;
                    note: string | null;
                }[];
                id: string;
                trackingNumber: string;
                customerName: string;
                pickupAddress: string;
                dropoffAddress: string;
                packageWeightKg: number;
                status: import("./lib/state-machine.js").OrderStatus;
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
                    status: import("./lib/state-machine.js").OrderStatus;
                    changedAt: string;
                    note: string | null;
                }[];
                id: string;
                trackingNumber: string;
                customerName: string;
                pickupAddress: string;
                dropoffAddress: string;
                packageWeightKg: number;
                status: import("./lib/state-machine.js").OrderStatus;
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
                    status: import("./lib/state-machine.js").OrderStatus;
                    changedAt: string;
                    note: string | null;
                }[];
                id: string;
                trackingNumber: string;
                customerName: string;
                pickupAddress: string;
                dropoffAddress: string;
                packageWeightKg: number;
                status: import("./lib/state-machine.js").OrderStatus;
                courierName: string | null;
                deletedAt: string | null;
                createdAt: string;
                updatedAt: string;
            };
            outputFormat: "json";
            status: 200;
        };
    };
}, "/orders"> | import("hono/types").MergeSchemaPath<{
    "/login": {
        $post: {
            input: {
                json: {
                    email: string;
                    password: string;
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
                    email: string;
                    password: string;
                };
            };
            output: {
                token: string;
                expiresAt: string;
                staff: {
                    id: string;
                    email: string;
                    name: string;
                };
            };
            outputFormat: "json";
            status: 200;
        };
    };
} & {
    "/me": {
        $get: {
            input: {};
            output: {
                id: string;
                email: string;
                name: string;
                expiresAt: string;
            };
            outputFormat: "json";
            status: 200;
        };
    };
}, "/auth">, "/", "/meta/statuses">;
/**
 * The single type the frontend needs. `hc<AppType>(...)` turns this into a
 * fully-typed client with no OpenAPI generation step in between.
 */
export type AppType = typeof app;
export default app;
