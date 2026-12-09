import {
  compileFilter,
  escapeLike,
  type FilterFields,
  FilterParam,
} from '@erxes/plugin-sdk/filter';
import { type ORPCErrorConstructorMap, ORPCError } from '@orpc/server';
import {
  and,
  desc,
  eq,
  getTableColumns,
  ilike,
  inArray,
  ne,
  or,
  type SQL,
  type SQLWrapper,
  sql,
} from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { recordActivity } from '#/activity.ts';
import { PERMISSIONS } from '#/core.ts';
import { foreignKeyViolation, type Tx, uniqueViolation } from '#/db/client.ts';
import {
  BRANCH_CATEGORIES,
  BRANCH_NAME_INDEX,
  BRANCH_RIGHTS,
  branches,
  REGISTRATION_MEMBERSHIP_TYPE_IDS,
} from '#/db/schema.ts';
import { reads, writes } from '#/orpc.ts';
import {
  branchManagerProcedures,
  branchReadPermissions,
  branchReadScope,
  branchWritePermissions,
  branchWriteScope,
} from './managers.ts';
import { BranchWebsiteProfile } from './website-profile.ts';

/** What a procedure returns: the row without `org_id`, which the caller already knows. */
const { orgId, ...columns } = getTableColumns(branches);

/**
 * What the list's filter bar can filter by: the paths and types of the UI's `ListFilter` fields
 * (`BranchesPage.tsx`), with the column each compares. A rule on another path answers 400.
 */
const FILTER_FIELDS = {
  'subject.name': { type: 'text', expr: branches.name },
  'subject.category': { type: 'select', expr: branches.category },
  'subject.rights': { type: 'select', expr: branches.rights },
} satisfies FilterFields;

const Name = z.string().trim().min(1).max(200);
const Category = z.enum(BRANCH_CATEGORIES);
const Rights = z.enum(BRANCH_RIGHTS);
const Text = z.string().trim().max(200).optional();

const MembershipTypeId = z.enum([
  ...REGISTRATION_MEMBERSHIP_TYPE_IDS.company,
  ...REGISTRATION_MEMBERSHIP_TYPE_IDS.customer,
]);

const differs = (column: SQLWrapper, value: string | undefined) =>
  value === undefined ? undefined : ne(column, value);

const BranchDetails = z.object({
  email: z.union([z.literal(''), z.email().max(254)]).optional(),
  leaderName: Text,
  leaderPhone: Text,
  contactName: Text,
  contactPhone: Text,
  website: Text,
  managerUserIds: z
    .array(z.string().trim().min(1).max(200))
    .max(100)
    .transform((ids) => [...new Set(ids)].toSorted())
    .optional(),
  allowedMembershipTypeIds: z
    .array(MembershipTypeId)
    .max(MembershipTypeId.options.length)
    .transform((ids) => [...new Set(ids)].toSorted())
    .nullish(),
  websiteProfile: BranchWebsiteProfile.nullish(),
});

/**
 * The row as the table stores it, flat and under its column names. A value the row lacks is
 * selected by the query and added with `.extend()`; no mapper reshapes rows.
 */
const Branch = createSelectSchema(branches, {
  websiteProfile: BranchWebsiteProfile.nullable(),
}).omit({
  orgId: true,
});

/** The failures a client can branch on: `isDefinedError(error) && error.code === ...`. */
const branchErrors = {
  BRANCH_NAME_TAKEN: {
    status: 409,
    message: 'Another branch has this name',
    data: z.object({ name: z.string() }),
  },
};

/** The one place Postgres's 23505 on the name index becomes BRANCH_NAME_TAKEN. */
const nameTaken =
  (errors: ORPCErrorConstructorMap<typeof branchErrors>, name: string) =>
  (error: unknown): never => {
    if (uniqueViolation(error) === BRANCH_NAME_INDEX)
      throw errors.BRANCH_NAME_TAKEN({ data: { name } });

    throw error;
  };

/**
 * Newest first, in keyset pages: `nextCursor` is the id to pass for the next page. `filter` and
 * `search` are what the list's filter bar holds (erxes-ui's `useListFilterParams()`).
 */
const list = reads(branchReadPermissions)
  .route({ method: 'GET' })
  .input(
    z.object({
      search: z.string().trim().max(200).optional(),
      filter: FilterParam.optional(),
      cursor: z.string().optional(),
      limit: z.coerce.number().int().min(1).max(100).default(50),
    }),
  )
  .output(
    z.object({ items: z.array(Branch), nextCursor: z.string().nullable(), totalCount: z.number() }),
  )
  .handler(async ({ input, context: { tx, member } }) => {
    const condition = and(
      input.search ? ilike(branches.name, `%${escapeLike(input.search)}%`) : undefined,
      compileFilter(FILTER_FIELDS, input.filter, { me: member.userId }),
      branchReadScope(member),
    );

    const after = input.cursor
      ? sql`(${branches.createdAt}, ${branches.id}) < (select created_at, id from ${branches} where id = ${input.cursor})`
      : undefined;

    const rows = await tx
      .select(columns)
      .from(branches)
      .where(and(condition, after))
      .orderBy(desc(branches.createdAt), desc(branches.id))
      .limit(input.limit + 1);

    const page = rows.slice(0, input.limit);

    return {
      items: page,
      nextCursor: rows.length > input.limit ? (page.at(-1)?.id ?? null) : null,
      totalCount: await tx.$count(branches, condition),
    };
  });

export const assertBranchEligibility = async (
  tx: Tx,
  ids: string[],
  membershipTypeId: string,
  existingIds: string[] = [],
) => {
  if (!ids.length) return;

  const rows = await tx
    .select({ id: branches.id, allowedMembershipTypeIds: branches.allowedMembershipTypeIds })
    .from(branches)
    .where(inArray(branches.id, ids))
    .orderBy(branches.id)
    .for('share');

  if (rows.length !== new Set(ids).size)
    throw new ORPCError('BAD_REQUEST', { message: 'No such branch' });

  if (
    rows.some(
      (branch) =>
        branch.allowedMembershipTypeIds !== null &&
        !branch.allowedMembershipTypeIds.includes(membershipTypeId) &&
        !existingIds.includes(branch.id),
    )
  ) {
    throw new ORPCError('BAD_REQUEST', {
      message: 'This branch is not available for the membership type',
    });
  }
};

const findBranch = async (tx: Tx, id: string, scope?: SQL) => {
  const [branch] = await tx
    .select(columns)
    .from(branches)
    .where(and(eq(branches.id, id), scope))
    .limit(1);

  if (!branch) throw new ORPCError('NOT_FOUND', { message: 'No such branch' });

  return branch;
};

/** One branch, for its panel in core's side panel and its own page. */
const get = reads(branchReadPermissions)
  .route({ method: 'GET' })
  .input(z.object({ id: z.string() }))
  .output(Branch)
  .handler(({ input, context: { tx, member } }) =>
    findBranch(tx, input.id, branchReadScope(member)),
  );

const create = writes(PERMISSIONS.branches.manage)
  .errors(branchErrors)
  .input(BranchDetails.extend({ name: Name, category: Category, rights: Rights }))
  .output(Branch)
  .handler(async ({ input, context: { tx, member }, errors }) => {
    const [branch] = await tx
      .insert(branches)
      .values({ ...input, orgId: member.orgId })
      .returning(columns)
      .catch(nameTaken(errors, input.name));

    if (!branch) throw new ORPCError('INTERNAL_SERVER_ERROR');

    await recordActivity(tx, member.userId, {
      record: 'branch',
      recordId: branch.id,
      name: branch.name,
      action: 'created',
    });

    return branch;
  });

const update = writes(branchWritePermissions)
  .errors(branchErrors)
  .input(
    BranchDetails.extend({
      id: z.string(),
      name: Name.optional(),
      category: Category.optional(),
      rights: Rights.optional(),
    }),
  )
  .output(Branch)
  .handler(async ({ input: { id, ...fields }, context: { tx, member }, errors }) => {
    const scope = branchWriteScope(member, fields);

    const changes = or(
      differs(branches.name, fields.name),
      differs(branches.category, fields.category),
      differs(branches.rights, fields.rights),
      differs(branches.email, fields.email),
      differs(branches.leaderName, fields.leaderName),
      differs(branches.leaderPhone, fields.leaderPhone),
      differs(branches.contactName, fields.contactName),
      differs(branches.contactPhone, fields.contactPhone),
      differs(branches.website, fields.website),
      fields.managerUserIds === undefined
        ? undefined
        : sql`${branches.managerUserIds} is distinct from ${sql.param(fields.managerUserIds, branches.managerUserIds)}::text[]`,
      fields.allowedMembershipTypeIds === undefined
        ? undefined
        : sql`${branches.allowedMembershipTypeIds} is distinct from ${fields.allowedMembershipTypeIds === null ? null : sql.param(fields.allowedMembershipTypeIds, branches.allowedMembershipTypeIds)}::text[]`,
      fields.websiteProfile === undefined
        ? undefined
        : sql`${branches.websiteProfile} is distinct from ${fields.websiteProfile === null ? null : JSON.stringify(fields.websiteProfile)}::jsonb`,
    );

    if (!changes) return findBranch(tx, id, scope);

    const [branch] = await tx
      .update(branches)
      .set(fields)
      .where(and(eq(branches.id, id), scope, changes))
      .returning(columns)
      .catch(nameTaken(errors, fields.name ?? ''));

    if (!branch) return findBranch(tx, id, scope);

    await recordActivity(tx, member.userId, {
      record: 'branch',
      recordId: branch.id,
      name: branch.name,
      action: 'updated',
    });

    return branch;
  });

const remove = writes(PERMISSIONS.branches.manage)
  .input(z.object({ id: z.string() }))
  .output(z.object({ id: z.string() }))
  .handler(async ({ input, context: { tx, member } }) => {
    const [branch] = await tx
      .delete(branches)
      .where(eq(branches.id, input.id))
      .returning({ id: branches.id, name: branches.name })
      .catch((error: unknown) => {
        if (foreignKeyViolation(error) === 'mto_events_org_branch_fk') {
          throw new ORPCError('CONFLICT', { message: 'This branch is linked to an event' });
        }

        throw error;
      });

    if (!branch) throw new ORPCError('NOT_FOUND', { message: 'No such branch' });

    await recordActivity(tx, member.userId, {
      record: 'branch',
      recordId: branch.id,
      name: branch.name,
      action: 'deleted',
    });

    return { id: branch.id };
  });

export const branchProcedures = { list, get, create, update, remove, ...branchManagerProcedures };
