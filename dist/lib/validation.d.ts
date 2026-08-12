import type { ValidationTargets } from 'hono';
import { z, type ZodType } from 'zod';
/**
 * `zValidator` with a shared failure hook, so a 400 looks identical whether it
 * came from a malformed JSON body, a bad query string or a non-UUID path param.
 * Every route boundary in this app goes through here — there are no hand-rolled
 * `if (!body.customerName) ...` chains anywhere in the codebase.
 */
export declare function validate<T extends ZodType, Target extends keyof ValidationTargets>(target: Target, schema: T): import("hono").MiddlewareHandler<import("hono").Env, string, {
    in: (undefined extends (T extends import("zod/v3").ZodType<any, import("zod/v3").ZodTypeDef, any> ? import("zod/v3").input<T> : T extends z.core.$ZodType<unknown, unknown, z.core.$ZodTypeInternals<unknown, unknown>> ? z.core.input<T> : never) ? true : false) extends true ? { [K in Target]?: ([T extends import("zod/v3").ZodType<any, import("zod/v3").ZodTypeDef, any> ? import("zod/v3").input<T> : T extends z.core.$ZodType<unknown, unknown, z.core.$ZodTypeInternals<unknown, unknown>> ? z.core.input<T> : never] extends [ValidationTargets[K]] ? ValidationTargets[K] & (T extends import("zod/v3").ZodType<any, import("zod/v3").ZodTypeDef, any> ? import("zod/v3").input<T> : T extends z.core.$ZodType<unknown, unknown, z.core.$ZodTypeInternals<unknown, unknown>> ? z.core.input<T> : never) : import("hono/validator").InferInput<T extends import("zod/v3").ZodType<any, import("zod/v3").ZodTypeDef, any> ? import("zod/v3").input<T> : T extends z.core.$ZodType<unknown, unknown, z.core.$ZodTypeInternals<unknown, unknown>> ? z.core.input<T> : never, K, import("hono/types").ParsedFormValue>) | undefined; } : { [K_1 in Target]: [T extends import("zod/v3").ZodType<any, import("zod/v3").ZodTypeDef, any> ? import("zod/v3").input<T> : T extends z.core.$ZodType<unknown, unknown, z.core.$ZodTypeInternals<unknown, unknown>> ? z.core.input<T> : never] extends [ValidationTargets[K_1]] ? ValidationTargets[K_1] & (T extends import("zod/v3").ZodType<any, import("zod/v3").ZodTypeDef, any> ? import("zod/v3").input<T> : T extends z.core.$ZodType<unknown, unknown, z.core.$ZodTypeInternals<unknown, unknown>> ? z.core.input<T> : never) : import("hono/validator").InferInput<T extends import("zod/v3").ZodType<any, import("zod/v3").ZodTypeDef, any> ? import("zod/v3").input<T> : T extends z.core.$ZodType<unknown, unknown, z.core.$ZodTypeInternals<unknown, unknown>> ? z.core.input<T> : never, K_1, import("hono/types").ParsedFormValue>; };
    out: { [K_2 in Target]: T extends import("zod/v3").ZodType<any, import("zod/v3").ZodTypeDef, any> ? import("zod/v3").output<T> : T extends z.core.$ZodType<unknown, unknown, z.core.$ZodTypeInternals<unknown, unknown>> ? z.core.output<T> : never; };
}, Response & import("hono").TypedResponse<{
    error: {
        code: string;
        message: string;
        details: {
            formErrors: string[];
            fieldErrors: {};
        };
    };
}, 400, "json">>;
