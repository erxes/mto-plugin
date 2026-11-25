import {
  compileFilter,
  escapeLike,
  type FilterFields,
  FilterParam,
} from '@erxes/plugin-sdk/filter';
import { ORPCError } from '@orpc/server';
import { and, desc, eq, getTableColumns, ilike, inArray, sql } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { recordActivity } from '#/activity.ts';
import { PERMISSIONS } from '#/core.ts';
import { reads, writes } from '#/orpc.ts';
import { isInlinePng, PARTNER_TYPES, partners } from './schema.ts';

const { orgId, ...columns } = getTableColumns(partners);

const Partner = createSelectSchema(partners).omit({ orgId: true });

const Fields = z.object({
  name: z.string().trim().min(1).max(200),
  type: z.enum(PARTNER_TYPES),
  logo: z
    .string()
    .trim()
    .refine((value) => value.length <= 2048 || isInlinePng(value))
    .optional(),
});

const FILTER_FIELDS = {
  'subject.name': { type: 'text', expr: partners.name },
  'subject.type': { type: 'select', expr: partners.type },
} satisfies FilterFields;

const list = reads(PERMISSIONS.partners.view)
  .route({ method: 'GET', summary: 'List partners, newest first, by name' })
  .input(
    z.object({
      search: z.string().trim().max(200).optional(),
      filter: FilterParam.optional(),
      cursor: z.string().optional(),
      limit: z.coerce.number().int().min(1).max(100).default(50),
    }),
  )
  .output(
    z.object({
      items: z.array(Partner),
      nextCursor: z.string().nullable(),
      totalCount: z.number(),
    }),
  )
  .handler(async ({ input, context: { tx, member } }) => {
    const condition = and(
      input.search ? ilike(partners.name, `%${escapeLike(input.search)}%`) : undefined,
      compileFilter(FILTER_FIELDS, input.filter, { me: member.userId }),
    );

    const after = input.cursor
      ? sql`(${partners.createdAt}, ${partners.id}) < (select created_at, id from ${partners} where id = ${input.cursor})`
      : undefined;

    const rows = await tx
      .select(columns)
      .from(partners)
      .where(and(condition, after))
      .orderBy(desc(partners.createdAt), desc(partners.id))
      .limit(input.limit + 1);

    const items = rows.slice(0, input.limit);

    return {
      items,
      nextCursor: rows.length > input.limit ? (items.at(-1)?.id ?? null) : null,
      totalCount: await tx.$count(partners, condition),
    };
  });

const get = reads(PERMISSIONS.partners.view)
  .route({ method: 'GET', summary: 'Get one partner by id' })
  .input(z.object({ id: z.string() }))
  .output(Partner)
  .handler(async ({ input, context: { tx } }) => {
    const [partner] = await tx.select(columns).from(partners).where(eq(partners.id, input.id));

    if (!partner) throw new ORPCError('NOT_FOUND', { message: 'No such partner' });

    return partner;
  });

const create = writes(PERMISSIONS.partners.manage)
  .route({ summary: 'Add a partner with its name, type and logo URL or inline PNG' })
  .input(Fields)
  .output(Partner)
  .handler(async ({ input, context: { tx, member } }) => {
    const [partner] = await tx
      .insert(partners)
      .values({ ...input, orgId: member.orgId })
      .returning(columns);

    if (!partner) throw new ORPCError('INTERNAL_SERVER_ERROR');

    await recordActivity(tx, member.userId, {
      record: 'partner',
      action: 'created',
      recordId: partner.id,
      name: partner.name,
      summary: 'Partner created',
    });

    return partner;
  });

const update = writes(PERMISSIONS.partners.manage)
  .route({ summary: "Change a partner's name, type or logo" })
  .input(
    Fields.partial()
      .extend({ id: z.string() })
      .refine(
        ({ name, type, logo }) => name !== undefined || type !== undefined || logo !== undefined,
        'Provide at least one field to update',
      ),
  )
  .output(Partner)
  .handler(async ({ input: { id, ...fields }, context: { tx, member } }) => {
    const [partner] = await tx
      .update(partners)
      .set(fields)
      .where(eq(partners.id, id))
      .returning(columns);

    if (!partner) throw new ORPCError('NOT_FOUND', { message: 'No such partner' });

    await recordActivity(tx, member.userId, {
      record: 'partner',
      action: 'updated',
      recordId: partner.id,
      name: partner.name,
      summary: 'Partner updated',
    });

    return partner;
  });

const remove = writes(PERMISSIONS.partners.manage)
  .route({ summary: 'Delete one partner or up to 500 at once, for good; this cannot be undone' })
  .input(
    z.union([z.object({ id: z.string() }), z.object({ ids: z.array(z.string()).min(1).max(500) })]),
  )
  .output(z.object({ ids: z.array(z.string()) }))
  .handler(async ({ input, context: { tx, member } }) => {
    const ids = 'id' in input ? [input.id] : [...new Set(input.ids)];

    const removed = await tx
      .delete(partners)
      .where(inArray(partners.id, ids))
      .returning({ id: partners.id, name: partners.name });

    if (removed.length !== ids.length)
      throw new ORPCError('NOT_FOUND', { message: 'One or more records could not be found' });

    await Promise.all(
      removed.map((row) =>
        recordActivity(tx, member.userId, {
          record: 'partner',
          action: 'deleted',
          recordId: row.id,
          name: row.name,
          summary: 'Partner deleted',
        }),
      ),
    );

    return { ids };
  });

export const partnerProcedures = { list, get, create, update, remove };
