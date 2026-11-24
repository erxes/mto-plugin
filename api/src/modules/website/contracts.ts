import { escapeLike } from '@erxes/plugin-sdk/filter';
import { os } from '@orpc/server';
import { z } from 'zod';

export const read = os.$context<{ orgId: string }>();

export const recordId = z.string().trim().min(1).max(200);
export const searchValue = z.string().trim().max(200).optional();

export const queryBoolean = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true')
  .optional();

export const pageInput = z.object({
  cursor: recordId.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const pageOutput = <T extends z.ZodType>(row: T) =>
  z.object({ items: z.array(row), nextCursor: z.string().nullable() });

export const searchPattern = (query: string | undefined) =>
  query ? `%${escapeLike(query)}%` : undefined;

export const pageOf = <T extends { id: string }>(rows: T[], limit: number) => {
  const items: T[] = [];
  let size = 0;

  for (const row of rows.slice(0, limit)) {
    size += Buffer.byteLength(JSON.stringify(row)) + 1;

    if (size > 900_000 && items.length > 0) break;

    items.push(row);
  }

  return { items, nextCursor: rows.length > items.length ? (items.at(-1)?.id ?? null) : null };
};
