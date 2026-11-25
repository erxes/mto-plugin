import {
  compileFilter,
  escapeLike,
  type FilterFields,
  FilterParam,
} from '@erxes/plugin-sdk/filter';
import { ORPCError } from '@orpc/server';
import {
  and,
  desc,
  eq,
  getTableColumns,
  ilike,
  inArray,
  isNull,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { recordActivity } from '#/activity.ts';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { eventCategories } from '#/modules/events/schema.ts';
import { reads, writes } from '#/orpc.ts';
import { categories } from './schema.ts';

const { orgId, ...columns } = getTableColumns(categories);
const parent = alias(categories, 'parent');
const selection = { ...columns, parentNameEn: parent.nameEn, parentNameMn: parent.nameMn };

const Category = createSelectSchema(categories).omit({ orgId: true }).extend({
  parentNameEn: z.string().nullable(),
  parentNameMn: z.string().nullable(),
});

const CategoryInput = z.object({
  nameEn: z.string().trim().min(1).max(200),
  nameMn: z.string().trim().min(1).max(200),
  logo: z.string().trim().max(2048).optional(),
  parentId: z.string().trim().min(1).nullable().optional(),
  isActive: z.boolean().optional(),
});

const Id = z.object({ id: z.string() });

const filterFields = {
  'subject.nameEn': { type: 'text', expr: categories.nameEn },
  'subject.nameMn': { type: 'text', expr: categories.nameMn },
  'subject.parentId': { type: 'select', expr: categories.parentId },
  'subject.isActive': { type: 'boolean', expr: categories.isActive },
} satisfies FilterFields;

const searchFor = (search: string) => {
  const pattern = `%${escapeLike(search)}%`;

  return or(ilike(categories.nameEn, pattern), ilike(categories.nameMn, pattern));
};

const selectCategories = (tx: Tx, where?: SQL) =>
  tx
    .select(selection)
    .from(categories)
    .leftJoin(parent, eq(categories.parentId, parent.id))
    .where(where);

const getCategory = async (tx: Tx, id: string) => {
  const [category] = await selectCategories(tx, eq(categories.id, id)).limit(1);

  if (!category) throw new ORPCError('NOT_FOUND', { message: 'Category not found' });

  return category;
};

const lockCategories = (tx: Tx, ids: string[]) =>
  tx
    .select(columns)
    .from(categories)
    .where(inArray(categories.id, ids))
    .orderBy(categories.id)
    .for('update');

const assertParent = async (tx: Tx, parentId: string, id?: string) => {
  if (parentId === id) {
    throw new ORPCError('BAD_REQUEST', { message: 'A category cannot be its own parent' });
  }

  const rows = await lockCategories(tx, id ? [id, parentId] : [parentId]);
  const parentRow = rows.find((row) => row.id === parentId);

  if (!parentRow) throw new ORPCError('BAD_REQUEST', { message: 'Parent category not found' });

  if (parentRow.parentId) {
    throw new ORPCError('BAD_REQUEST', { message: 'Choose a top-level parent category' });
  }

  if (id && (await tx.$count(categories, eq(categories.parentId, id)))) {
    throw new ORPCError('CONFLICT', { message: 'A category with children cannot have a parent' });
  }
};

const list = reads(PERMISSIONS.categories.view)
  .route({
    method: 'GET',
    summary: 'List the event categories, newest first, searchable by English or Mongolian name',
  })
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
      items: z.array(Category),
      nextCursor: z.string().nullable(),
      totalCount: z.number(),
    }),
  )
  .handler(async ({ input, context: { tx, member } }) => {
    const condition = and(
      input.search ? searchFor(input.search) : undefined,
      compileFilter(filterFields, input.filter, { me: member.userId }),
    );

    const after = input.cursor
      ? sql`(${categories.createdAt}, ${categories.id}) < (select created_at, id from ${categories} where id = ${input.cursor})`
      : undefined;

    const rows = await selectCategories(tx, and(condition, after))
      .orderBy(desc(categories.createdAt), desc(categories.id))
      .limit(input.limit + 1);

    const items = rows.slice(0, input.limit);

    return {
      items,
      nextCursor: rows.length > input.limit ? (items.at(-1)?.id ?? null) : null,
      totalCount: await tx.$count(categories, condition),
    };
  });

const options = reads([
  PERMISSIONS.categories.view,
  PERMISSIONS.events.view,
  PERMISSIONS.events.branchManage,
])
  .route({
    method: 'GET',
    summary: 'List up to 100 categories for a picker, by English name, optionally only top-level',
  })
  .input(
    z.object({
      search: z.string().trim().max(200).optional(),
      ids: z.array(z.string()).max(100).optional(),
      onlyParents: z.boolean().optional(),
    }),
  )
  .output(
    z.array(
      Category.pick({
        id: true,
        nameEn: true,
        nameMn: true,
        parentId: true,
        parentNameEn: true,
        parentNameMn: true,
      }),
    ),
  )
  .handler(({ input, context: { tx } }) =>
    tx
      .select({
        id: categories.id,
        nameEn: categories.nameEn,
        nameMn: categories.nameMn,
        parentId: categories.parentId,
        parentNameEn: parent.nameEn,
        parentNameMn: parent.nameMn,
      })
      .from(categories)
      .leftJoin(parent, eq(categories.parentId, parent.id))
      .where(
        and(
          input.onlyParents ? isNull(categories.parentId) : undefined,
          input.ids ? inArray(categories.id, input.ids) : undefined,
          input.search ? searchFor(input.search) : undefined,
        ),
      )
      .orderBy(categories.nameEn, categories.id)
      .limit(100),
  );

const access = reads(PERMISSIONS.categories.view)
  .route({
    method: 'GET',
    summary: 'Tell whether the member can create, change and delete categories',
  })
  .input(z.object({}))
  .output(z.object({ canManage: z.boolean() }))
  .handler(({ context: { member } }) => ({
    canManage: member.canChange() && member.can(PERMISSIONS.categories.manage),
  }));

const get = reads(PERMISSIONS.categories.view)
  .route({ method: 'GET', summary: "Read one category with its parent's names" })
  .input(Id)
  .output(Category)
  .handler(({ input, context: { tx } }) => getCategory(tx, input.id));

const create = writes(PERMISSIONS.categories.manage)
  .route({ summary: 'Create a category, optionally under a top-level parent' })
  .input(CategoryInput)
  .output(Category)
  .handler(async ({ input, context: { tx, member } }) => {
    if (input.parentId) await assertParent(tx, input.parentId);

    const [row] = await tx
      .insert(categories)
      .values({ ...input, orgId: member.orgId })
      .returning(columns);

    if (!row) throw new ORPCError('INTERNAL_SERVER_ERROR');
    await recordActivity(tx, member.userId, {
      record: 'category',
      recordId: row.id,
      name: row.nameEn,
      action: 'created',
      summary: 'Category created',
    });

    return getCategory(tx, row.id);
  });

const update = writes(PERMISSIONS.categories.manage)
  .route({ summary: "Change a category's names, logo, parent or active state" })
  .input(CategoryInput.partial().extend(Id.shape))
  .output(Category)
  .handler(async ({ input: { id, ...input }, context: { tx, member } }) => {
    if (!Object.keys(input).length) return getCategory(tx, id);

    if (input.parentId) await assertParent(tx, input.parentId, id);

    const [row] = await tx
      .update(categories)
      .set(input)
      .where(eq(categories.id, id))
      .returning(columns);

    if (!row) throw new ORPCError('NOT_FOUND', { message: 'Category not found' });
    await recordActivity(tx, member.userId, {
      record: 'category',
      recordId: row.id,
      name: row.nameEn,
      action: 'updated',
      summary: 'Category updated',
    });

    return getCategory(tx, row.id);
  });

const remove = writes(PERMISSIONS.categories.manage)
  .route({ summary: 'Delete a category for good, once it has no child categories and no events' })
  .input(Id)
  .output(Id)
  .handler(async ({ input: { id }, context: { tx, member } }) => {
    const [row] = await lockCategories(tx, [id]);

    if (!row) throw new ORPCError('NOT_FOUND', { message: 'Category not found' });

    if (await tx.$count(categories, eq(categories.parentId, id))) {
      throw new ORPCError('CONFLICT', {
        message: 'Remove child categories before removing their parent',
      });
    }

    if (await tx.$count(eventCategories, eq(eventCategories.categoryId, id))) {
      throw new ORPCError('CONFLICT', {
        message: 'Remove this category from its events before deleting it',
      });
    }

    await tx.delete(categories).where(eq(categories.id, id));
    await recordActivity(tx, member.userId, {
      record: 'category',
      recordId: row.id,
      name: row.nameEn,
      action: 'deleted',
      summary: 'Category deleted',
    });

    return { id };
  });

export const categoryProcedures = { list, options, access, get, create, update, remove };
