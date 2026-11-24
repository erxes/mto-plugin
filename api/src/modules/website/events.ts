import { ORPCError, os } from '@orpc/server';
import { and, desc, eq, gte, ilike, inArray, lt, lte, or, sql } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { type Tx, withOrg } from '#/db/client.ts';
import { registrationReviews } from '#/db/schema.ts';
import { categories } from '#/modules/categories/schema.ts';
import { eventCategories, events as eventRows } from '#/modules/events/schema.ts';
import {
  isReady,
  ownedRegistration,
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

const customerVisibility = async (tx: Tx, customerId: string) => {
  const application = await ownedRegistration(tx, customerId);

  if (!isReady(application) || application.status !== 'submitted') return publicEvent;

  const [review] = await tx
    .select()
    .from(registrationReviews)
    .where(eq(registrationReviews.id, application.id));

  if (
    !review?.adminApprovedAt ||
    !review.ceoApprovedAt ||
    review.paymentStatus === 'unpaid' ||
    !review.membershipValidUntil ||
    review.membershipValidUntil < new Date() ||
    review.holdStatus ||
    review.manualStatus === 'expired' ||
    review.rejectedAt
  )
    return publicEvent;

  return and(
    publishedEvent,
    or(
      publicAudience,
      eq(eventRows.visibility, 'all_members'),
      and(
        eq(eventRows.visibility, 'branch_members'),
        inArray(eventRows.branchAssociationId, application.branchIds),
      ),
    ),
  );
};

const Filters = pageInput.extend({
  categoryId: recordId.optional(),
  startDateFrom: DateTime,
  startDateTo: DateTime,
  searchValue,
});

const listEvents = async (input: z.infer<typeof Filters>, orgId: string, customerId?: string) => {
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
    const visible = customerId ? await customerVisibility(tx, customerId) : publicEvent;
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

const customer = os.$context<{ customer: RegistrationCustomer }>();

export const customerEvents = customer
  .route({ method: 'GET', path: '/events' })
  .input(Filters)
  .output(pageOutput(Event.omit({ image: true }).extend({ hasImage: z.boolean() })))
  .handler(
    async ({
      input,
      context: {
        customer: { orgId, customerId },
      },
    }) => {
      const { items, nextCursor } = await listEvents(input, orgId, customerId);

      return {
        items: items.map(({ image, ...event }) => ({ ...event, hasImage: Boolean(image) })),
        nextCursor,
      };
    },
  );

export const customerEventImage = customer
  .route({ method: 'GET', path: '/events/{id}/image' })
  .input(z.object({ id: recordId }))
  .output(z.object({ url: z.url() }))
  .handler(
    async ({
      input,
      context: {
        customer: { orgId, customerId },
      },
    }) => {
      const url = await withOrg(orgId, async (tx) => {
        const visible = await customerVisibility(tx, customerId);

        const [event] = await tx
          .select({ image: eventRows.image })
          .from(eventRows)
          .where(and(eq(eventRows.id, input.id), visible))
          .limit(1);

        return event?.image;
      });

      const image = url && (await imageUrl(orgId, url));

      if (!image) throw new ORPCError('NOT_FOUND', { message: 'Image not found' });

      return { url: image };
    },
  );
