import { zValidator } from '@hono/zod-validator';
import type { ValidationTargets } from 'hono';
import { z, type ZodType } from 'zod';

/**
 * `zValidator` with a shared failure hook, so a 400 looks identical whether it
 * came from a malformed JSON body, a bad query string or a non-UUID path param.
 * Every route boundary in this app goes through here — there are no hand-rolled
 * `if (!body.customerName) ...` chains anywhere in the codebase.
 */
export function validate<T extends ZodType, Target extends keyof ValidationTargets>(
  target: Target,
  schema: T,
) {
  return zValidator(target, schema, (result, c) => {
    if (!result.success) {
      return c.json(
        {
          error: {
            code: 'VALIDATION_ERROR',
            message: `Invalid ${target === 'json' ? 'request body' : target}`,
            details: z.flattenError(result.error),
          },
        },
        400,
      );
    }
    return undefined;
  });
}
