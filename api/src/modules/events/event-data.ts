import { type FilterFields } from '@erxes/plugin-sdk/filter';
import { ORPCError } from '@orpc/server';
import { alias } from 'drizzle-orm/pg-core';
import { and, eq, getTableColumns, inArray, notInArray, sql, type SQL } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import type { Tx } from '#/db/client.ts';
import { branches, contacts, websiteRegistrations } from '#/db/schema.ts';
import { categories } from '#/modules/categories/schema.ts';
import {
  contactApplicationLink,
  registrationDisplayName,
} from '#/modules/registrationReview/listFields.ts';
import {
  EVENT_STATUSES,
  EVENT_VISIBILITIES,
  eventBranches,
  eventCategories,
  eventCollaborations,
  events,
} from './schema.ts';

export const EventId = z.object({ id: z.string() });
const Status = z.enum(EVENT_STATUSES);
const Visibility = z.enum(EVENT_VISIBILITIES);
const Title = z.string().trim().min(1).max(200);

const DateTime = z.union([
  z.date(),
  z.iso.datetime({ offset: true }).transform((value) => new Date(value)),
]);

export const EventInput = z.object({
  titleEn: Title,
  titleMn: Title,
  descriptionEn: z.string().trim().max(20000).optional(),
  descriptionMn: z.string().trim().max(20000).optional(),
  image: z.string().trim().max(2048).optional(),
  startDate: DateTime,
  endDate: DateTime,
  location: z.string().trim().max(500).optional(),
  categoryIds: z.array(z.string().trim().min(1)).min(1).max(100),
  status: Status.optional(),
  visibility: Visibility.optional(),
  isActive: z.boolean().optional(),
  branchAssociationId: z.string().trim().min(1).nullable().optional(),
  branchIds: z.array(z.string().trim().min(1)).max(100).optional(),
});

const { orgId: ignoredOrgId, ...columns } = getTableColumns(events);
const branchRow = alias(branches, 'branch');

const categoryIds = sql<string[]>`array(select ${eventCategories.categoryId} from ${eventCategories}
  where ${eventCategories.eventId} = ${events.id} order by ${eventCategories.categoryId})`;

const categoryNames = (column: typeof categories.nameEn | typeof categories.nameMn) => sql<string>`
  coalesce((select string_agg(${column}, ', ' order by ${column}) from ${eventCategories}
    join ${categories} on ${categories.id} = ${eventCategories.categoryId}
    where ${eventCategories.eventId} = ${events.id}), '')
`;

const PrivateBranch = z.object({ id: z.string(), name: z.string(), collaborating: z.boolean() });

const privateBranches = sql<z.infer<typeof PrivateBranch>[]>`coalesce((
  select json_agg(json_build_object(
    'id', ${branches.id},
    'name', ${branches.name},
    'collaborating', ${eventBranches.collaboratingAt} is not null
  ) order by ${branches.name}, ${branches.id})
  from ${eventBranches}
  join ${branches} on ${branches.id} = ${eventBranches.branchId}
  where ${eventBranches.eventId} = ${events.id}), '[]'::json)`;

const CollaboratingMember = z.object({ id: z.string(), name: z.string() });

const collaboratingMembers = sql<z.infer<typeof CollaboratingMember>[]>`coalesce((
  select json_agg(json_build_object(
    'id', ${websiteRegistrations.id},
    'name', ${registrationDisplayName}
  ) order by ${registrationDisplayName}, ${websiteRegistrations.id})
  from ${eventCollaborations}
  join ${websiteRegistrations} on ${websiteRegistrations.id} = ${eventCollaborations.registrationId}
  left join ${contacts} on ${contactApplicationLink}
  where ${eventCollaborations.eventId} = ${events.id}
    and ${websiteRegistrations.archivedAt} is null
    and exists (
      select 1 from ${eventBranches}
      where ${eventBranches.eventId} = ${events.id}
        and ${eventBranches.branchId} = any(${websiteRegistrations.branchIds})
    )), '[]'::json)`;

export const Event = createSelectSchema(events, { status: Status, visibility: Visibility })
  .omit({ orgId: true })
  .extend({
    categoryIds: z.array(z.string()),
    branchName: z.string().nullable(),
    categoryNamesEn: z.string(),
    categoryNamesMn: z.string(),
    privateBranches: z.array(PrivateBranch),
    collaboratingMembers: z.array(CollaboratingMember),
  });

export const filterFields = {
  'subject.titleEn': { type: 'text', expr: events.titleEn },
  'subject.titleMn': { type: 'text', expr: events.titleMn },
  'subject.location': { type: 'text', expr: events.location },
  'subject.status': { type: 'select', expr: events.status },
  'subject.isActive': { type: 'boolean', expr: events.isActive },
  'subject.categoryIds': { type: 'select', expr: categoryIds, array: true },
  'subject.visibility': { type: 'select', expr: events.visibility },
  'subject.startDate': { type: 'date', expr: events.startDate },
  'subject.branchAssociationId': { type: 'select', expr: events.branchAssociationId },
  'subject.ownership': {
    type: 'select',
    expr: sql`case when ${events.branchAssociationId} is null then 'mto' else 'branch' end`,
  },
} satisfies FilterFields;

export const selectEvents = (tx: Tx, where?: SQL) =>
  tx
    .select({
      ...columns,
      categoryIds,
      branchName: branchRow.name,
      categoryNamesEn: categoryNames(categories.nameEn),
      categoryNamesMn: categoryNames(categories.nameMn),
      privateBranches,
      collaboratingMembers,
    })
    .from(events)
    .leftJoin(branchRow, eq(events.branchAssociationId, branchRow.id))
    .where(where);

export const loadEvent = async (tx: Tx, id: string, scope?: SQL) => {
  const [event] = await selectEvents(tx, and(eq(events.id, id), scope)).limit(1);

  if (!event) throw new ORPCError('NOT_FOUND', { message: 'Event not found' });

  return event;
};

export const lockEvent = async (tx: Tx, id: string, scope?: SQL) => {
  const [row] = await tx
    .select({ id: events.id })
    .from(events)
    .where(and(eq(events.id, id), scope))
    .for('update');

  if (!row) throw new ORPCError('NOT_FOUND', { message: 'Event not found' });

  return loadEvent(tx, id);
};

export const assertEventDetails = (
  detail: Pick<
    z.infer<typeof Event>,
    'startDate' | 'endDate' | 'visibility' | 'branchAssociationId'
  > & { branchIds: string[] },
) => {
  if (detail.endDate < detail.startDate) {
    throw new ORPCError('BAD_REQUEST', { message: 'End date must be on or after the start date' });
  }

  if (detail.visibility === 'branch_members' && !detail.branchIds.length) {
    throw new ORPCError('BAD_REQUEST', {
      message: 'Select at least one branch association',
    });
  }
};

export const assertBranch = async (tx: Tx, id: string | null) => {
  if (!id) return;

  const [branch] = await tx
    .select({ id: branches.id })
    .from(branches)
    .where(eq(branches.id, id))
    .for('key share');

  if (!branch) throw new ORPCError('BAD_REQUEST', { message: 'Branch association not found' });
};

export const assignCategories = async (tx: Tx, orgId: string, eventId: string, ids: string[]) => {
  const uniqueIds = [...new Set(ids)];

  const rows = await tx
    .select({ id: categories.id })
    .from(categories)
    .where(inArray(categories.id, uniqueIds))
    .orderBy(categories.id)
    .for('key share');

  if (rows.length !== uniqueIds.length) {
    throw new ORPCError('BAD_REQUEST', { message: 'One or more categories could not be found' });
  }

  await tx.delete(eventCategories).where(eq(eventCategories.eventId, eventId));
  await tx
    .insert(eventCategories)
    .values(uniqueIds.map((categoryId) => ({ eventId, categoryId, orgId })));
};

export const assignBranches = async (tx: Tx, orgId: string, eventId: string, ids: string[]) => {
  const uniqueIds = [...new Set(ids)];

  if (uniqueIds.length) {
    const rows = await tx
      .select({ id: branches.id })
      .from(branches)
      .where(inArray(branches.id, uniqueIds))
      .orderBy(branches.id)
      .for('key share');

    if (rows.length !== uniqueIds.length) {
      throw new ORPCError('BAD_REQUEST', {
        message: 'One or more branch associations could not be found',
      });
    }
  }

  await tx
    .delete(eventBranches)
    .where(
      and(
        eq(eventBranches.eventId, eventId),
        uniqueIds.length ? notInArray(eventBranches.branchId, uniqueIds) : undefined,
      ),
    );

  if (uniqueIds.length) {
    await tx
      .insert(eventBranches)
      .values(uniqueIds.map((branchId) => ({ eventId, branchId, orgId })))
      .onConflictDoNothing();
  }
};
