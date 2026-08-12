import { type AuthEnv } from '../middleware/auth.js';
export declare const authRoute: import("hono/hono-base").HonoBase<AuthEnv, {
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
}, "/", "/me">;
export type AuthRoute = typeof authRoute;
