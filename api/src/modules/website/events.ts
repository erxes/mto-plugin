import { passCoreError } from '@erxes/plugin-sdk';
import { ORPCError, os } from '@orpc/server';
import {
  and,
  desc,
  eq,
  exists,
  gte,
  ilike,
  inArray,
  lt,
  lte,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { core } from '#/core.ts';
import { type Tx, withOrg } from '#/db/client.ts';
import { branches, registrationReviews } from '#/db/schema.ts';
import { categories } from '#/modules/categories/schema.ts';
import { eventBranches, eventCategories, events as eventRows } from '#/modules/events/schema.ts';
import {
  isReady,
  ownedRegistrations,
  type RegistrationCustomer,
} from '#/modules/registration/registrations.ts';
import {
  pageInput,
  pageOf,
  pageOutput,
  read,
  recordId,
  searchPattern,
  searchValue,
} from './contracts.ts';
import { imageUrl, publicImages } from './media.ts';

const Event = createSelectSchema(eventRows)
  .pick({
    id: true,
    titleEn: true,
    titleMn: true,
    descriptionEn: true,
    descriptionMn: true,
    image: true,
    startDate: true,
    endDate: true,
    location: true,
  })
  .extend({ categoryIds: z.array(z.string()) });

const DateTime = z.union([z.iso.date(), z.iso.datetime({ offset: true })]).optional();

const dateFrom = (value: string) =>
  new Date(value.length === 10 ? `${value}T00:00:00+08:00` : value);

const dateTo = (value: string) =>
  value.length === 10
    ? lt(eventRows.startDate, new Date(dateFrom(value).getTime() + 86_400_000))
    : lte(eventRows.startDate, new Date(value));

const publicCategoryIds = (tx: Tx) =>
  sql<string[]>`array(${tx
    .select({ id: eventCategories.categoryId })
    .from(eventCategories)
    .innerJoin(categories, eq(categories.id, eventCategories.categoryId))
    .where(and(eq(eventCategories.eventId, eventRows.id), eq(categories.isActive, true)))
    .orderBy(eventCategories.categoryId)})`;

const publishedEvent = and(eq(eventRows.isActive, true), eq(eventRows.status, 'published'));
const publicAudience = eq(eventRows.visibility, 'public');

export const publicEvent = and(publishedEvent, publicAudience);

const isActiveMember = async (
  tx: Tx,
  application: Awaited<ReturnType<typeof ownedRegistrations>>[number],
) => {
  if (!isReady(application) || application.status !== 'submitted') return false;

  const [review] = await tx
    .select()
    .from(registrationReviews)
    .where(eq(registrationReviews.id, application.id));

  return !(
    !review?.adminApprovedAt ||
    !review.ceoApprovedAt ||
    review.paymentStatus === 'unpaid' ||
    !review.membershipValidUntil ||
    review.membershipValidUntil < new Date() ||
    review.holdStatus ||
    review.manualStatus === 'expired' ||
    review.rejectedAt
  );
};

export const memberRegistration = async (tx: Tx, customerId: string) => {
  const applications = await ownedRegistrations(tx, customerId);
  const active = await Promise.all(applications.map((row) => isActiveMember(tx, row)));

  return applications.find((_, index) => active[index]);
};

const customerVisibility = async (tx: Tx, customerId: string) => {
  const application = await memberRegistration(tx, customerId);

  if (!application) return publicEvent;

  return and(
    publishedEvent,
    or(
      publicAudience,
      eq(eventRows.visibility, 'all_members'),
      privateEvent(tx, application.branchIds),
    ),
  );
};

export const branchAccounts = async (orgId: string, customerId: string) => {
  const profile = await core
    .forOrg(orgId)
    .customers.get({ id: customerId })
    .catch(passCoreError('customers'));

  const email = profile.primaryEmail?.trim().toLowerCase();

  if (!email) return [];

  return withOrg(orgId, (tx) =>
    tx
      .select({ id: branches.id, name: branches.name })
      .from(branches)
      .where(sql`lower(btrim(${branches.email})) = ${email}`)
      .orderBy(branches.name, branches.id),
  );
};

export const privateEvent = (tx: Tx, branchIds: string[]) =>
  and(
    publishedEvent,
    eq(eventRows.visibility, 'branch_members'),
    exists(
      tx
        .select({ id: eventBranches.eventId })
        .from(eventBranches)
        .where(
          and(eq(eventBranches.eventId, eventRows.id), inArray(eventBranches.branchId, branchIds)),
        ),
    ),
  );

type Audience = (tx: Tx) => SQL | undefined | Promise<SQL | undefined>;

export const Filters = pageInput.extend({
  categoryId: recordId.optional(),
  startDateFrom: DateTime,
  startDateTo: DateTime,
  searchValue,
});

export const listEvents = async (
  input: z.infer<typeof Filters>,
  orgId: string,
  audience: Audience = () => publicEvent,
) => {
  const {
    id,
    titleEn,
    titleMn,
    descriptionEn,
    descriptionMn,
    image,
    startDate,
    endDate,
    location,
  } = eventRows;

  const pattern = searchPattern(input.searchValue);

  const rows = await withOrg(orgId, async (tx) => {
    const visible = await audience(tx);
    const categoryIds = publicCategoryIds(tx);

    return tx
      .select({
        id,
        titleEn,
        titleMn,
        descriptionEn,
        descriptionMn,
        image,
        startDate,
        endDate,
        location,
        categoryIds,
      })
      .from(eventRows)
      .where(
        and(
          visible,
          input.categoryId ? sql`${input.categoryId} = any(${categoryIds})` : undefined,
          input.startDateFrom ? gte(startDate, dateFrom(input.startDateFrom)) : undefined,
          input.startDateTo ? dateTo(input.startDateTo) : undefined,
          pattern
            ? or(ilike(titleEn, pattern), ilike(titleMn, pattern), ilike(location, pattern))
            : undefined,
          input.cursor
            ? sql`(${startDate}, ${id}) < (select start_date, id from ${eventRows} where id = ${input.cursor} and ${visible})`
            : undefined,
        ),
      )
      .orderBy(desc(startDate), desc(id))
      .limit(input.limit + 1);
  });

  return pageOf(rows, input.limit);
};

export const events = read
  .route({ method: 'GET', path: '/events' })
  .input(Filters)
  .output(pageOutput(Event))
  .handler(async ({ input, context: { orgId } }) => {
    const { items, nextCursor } = await listEvents(input, orgId);

    return { items: await publicImages(orgId, items, 'image'), nextCursor };
  });

export const customer = os.$context<{ customer: RegistrationCustomer }>();
export const CustomerEvent = Event.omit({ image: true }).extend({ hasImage: z.boolean() });

export const customerEvents = customer
  .route({ method: 'GET', path: '/me/events' })
  .input(Filters)
  .output(pageOutput(CustomerEvent))
  .handler(
    async ({
      input,
      context: {
        customer: { orgId, customerId },
      },
    }) => {
      const { items, nextCursor } = await listEvents(input, orgId, (tx) =>
        customerVisibility(tx, customerId),
      );

      return {
        items: items.map(({ image, ...event }) => ({ ...event, hasImage: Boolean(image) })),
        nextCursor,
      };
    },
  );

const eventImage = (orgId: string, id: string, audience: Audience) =>
  withOrg(orgId, async (tx) => {
    const [event] = await tx
      .select({ image: eventRows.image })
      .from(eventRows)
      .where(and(eq(eventRows.id, id), await audience(tx)))
      .limit(1);

    return event?.image;
  });

const privateEventImage = async (orgId: string, customerId: string, id: string) => {
  const branchIds = (await branchAccounts(orgId, customerId)).map((branch) => branch.id);

  return branchIds.length ? eventImage(orgId, id, (tx) => privateEvent(tx, branchIds)) : undefined;
};

export const customerEventImage = customer
  .route({ method: 'GET', path: '/me/events/{id}/image' })
  .input(z.object({ id: recordId }))
  .output(z.object({ url: z.url() }))
  .handler(
    async ({
      input,
      context: {
        customer: { orgId, customerId },
      },
    }) => {
      const url =
        (await eventImage(orgId, input.id, (tx) => customerVisibility(tx, customerId))) ||
        (await privateEventImage(orgId, customerId, input.id));

      const image = url && (await imageUrl(orgId, url));

      if (!image) throw new ORPCError('NOT_FOUND', { message: 'Image not found' });

      return { url: image };
    },
  );
