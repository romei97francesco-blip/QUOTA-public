import type { z } from 'zod';
import { HttpError } from './errors.js';

export function parseBody<T>(schema: z.ZodType<T, any>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new HttpError(400, issue?.message ?? 'Dati non validi');
  }
  return result.data;
}
