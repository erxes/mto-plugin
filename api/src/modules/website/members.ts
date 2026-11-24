import { ORPCError } from '@orpc/server';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
  or,
  sql,
} from 'drizzle-orm';
import { z } from 'zod';
import { type Tx, withOrg } from '#/db/client.ts';
import {
  branches,
  BRANCH_CATEGORIES,
  BRANCH_RIGHTS,
  REGISTRATION_MEMBERSHIP_TYPE_IDS,
  registrationReviews as reviews,
  websiteRegistrations as applications,
} from '#/db/schema.ts';
import { publicBranchProfiles } from './branch-media.ts';
import {
  pageInput,
  pageOf,
  pageOutput,
  read,
  recordId,
  searchPattern,
  searchValue,
} from './contracts.ts';
import {
  MemberType,
  profileFields,
  publicAnswers,
  PublicAnswers,
  publicNames,
} from './memberFields.ts';
import {
  MemberPictureSlot,
  MemberSocialLink,
  memberCoverReferences,
  memberImageReference,
  memberSocialLinks,
  resolveMemberImage,
} from './memberProfileMedia.ts';

const Member = z.object({
  id: recordId,
  status: z.literal('active'),
  createdAt: z.date(),
  membershipTypeId: MemberType,
  name: z.string().nullable(),
  profileBusinessNameMn: z.string().nullable(),
  profileBusinessNameEn: z.string().nullable(),
  profilePhone: z.string().nullable(),
  profileEmail: z.string().nullable(),
  profileWebsite: z.string().nullable(),
  profileAddress: z.string().nullable(),
  profileCertificateNo: z.string().nullable(),
  profileBundleTitle: z.string().nullable(),
  profileDomain: z.string().nullable(),
  hasLogo: z.boolean(),
});

const Branch = z.object({
  id: recordId,
  name: z.string(),
  category: z.enum(BRANCH_CATEGORIES),
  rights: z.enum(BRANCH_RIGHTS),
  logo: z.string().nullable(),
});

const Cursor = z
  .string()
  .max(440)
  .transform((value, context) => {
    const separator = value.indexOf('~');

    const parsed = z.object({ createdAt: z.iso.datetime(), id: recordId }).safeParse({
      createdAt: value.slice(0, separator),
      id: value.slice(separator + 1),
    });

    if (separator < 0 || !parsed.success) {
      context.addIssue({ code: 'custom', message: 'Invalid member cursor' });

      return z.NEVER;
    }

    return { createdAt: new Date(parsed.data.createdAt), id: parsed.data.id };
  });

const { id, membershipTypeId, createdAt } = applications;

const sortTime = sql`date_trunc('milliseconds', ${createdAt})`;

const eligible = and(
  eq(applications.contactType, 'company'),
  inArray(membershipTypeId, REGISTRATION_MEMBERSHIP_TYPE_IDS.company),
  eq(applications.status, 'submitted'),
  isNull(applications.archivedAt),
  isNull(reviews.holdStatus),
  isNull(reviews.rejectedAt),
  sql`${reviews.manualStatus} is distinct from 'expired'`,
  isNotNull(reviews.adminApprovedAt),
  isNotNull(reviews.ceoApprovedAt),
  inArray(reviews.paymentStatus, ['paid', 'manual_verified']),
  gte(reviews.membershipValidUntil, sql`now()`),
  sql`coalesce(${applications.answers} ->> 'profileIsActive', 'true') <> 'false'`,
);

const columns = {
  id,
  status: sql<'active'>`'active'`,
  createdAt,
  membershipTypeId,
  ...profileFields,
};

const matchingReview = and(eq(id, reviews.id), eq(applications.orgId, reviews.orgId));

const mediaColumns = {
  logoReference: sql<unknown>`${applications.answers} -> 'profileIcon'`,
  fileIds: applications.fileIds,
};

const countsByType = (tx: Tx) =>
  tx
    .select({ membershipTypeId, count: count() })
    .from(applications)
    .innerJoin(reviews, matchingReview)
    .where(eligible)
    .groupBy(membershipTypeId)
    .orderBy(membershipTypeId);

export const members = read
  .route({ method: 'GET', path: '/members', summary: 'List public organization members' })
  .input(
    pageInput.extend({
      cursor: Cursor.optional(),
      membershipTypeId: MemberType.optional(),
      searchValue,
    }),
  )
  .output(
    pageOutput(Member).extend({
      totalCount: z.number(),
      byMembershipType: z.array(z.object({ membershipTypeId: MemberType, count: z.number() })),
    }),
  )
  .handler(({ input, context: { orgId } }) =>
    withOrg(orgId, async (tx) => {
      const pattern = searchPattern(input.searchValue);

      const filter = and(
        eligible,
        input.membershipTypeId ? eq(membershipTypeId, input.membershipTypeId) : undefined,
        pattern ? or(...publicNames.map((name) => ilike(name, pattern))) : undefined,
      );

      const after =
        input.cursor &&
        or(
          sql`${sortTime} < ${input.cursor.createdAt.toISOString()}::timestamptz`,
          and(
            sql`${sortTime} = ${input.cursor.createdAt.toISOString()}::timestamptz`,
            gt(id, input.cursor.id),
          ),
        );

      const rows = await tx
        .select({ ...columns, ...mediaColumns })
        .from(applications)
        .innerJoin(reviews, matchingReview)
        .where(and(filter, after))
        .orderBy(desc(sortTime), asc(id))
        .limit(input.limit + 1);

      const [total] = await tx
        .select({ count: count() })
        .from(applications)
        .innerJoin(reviews, matchingReview)
        .where(filter);

      const byMembershipType = await countsByType(tx);
      const page = pageOf(rows, input.limit);
      const last = page.items.at(-1);

      return {
        items: page.items.map(({ logoReference, fileIds, ...row }) => ({
          ...row,
          membershipTypeId: MemberType.parse(row.membershipTypeId),
          hasLogo: Boolean(memberImageReference(logoReference, fileIds)),
        })),
        totalCount: total?.count ?? 0,
        byMembershipType: byMembershipType.map((row) => ({
          ...row,
          membershipTypeId: MemberType.parse(row.membershipTypeId),
        })),
        nextCursor: page.nextCursor && last ? `${last.createdAt.toISOString()}~${last.id}` : null,
      };
    }),
  );

const branchesFor = (tx: Tx, branchIds: string[]) =>
  tx
    .select({
      id: branches.id,
      name: branches.name,
      category: branches.category,
      rights: branches.rights,
      websiteProfile: sql<{
        logo: string | null;
      } | null>`jsonb_build_object('logo', ${branches.websiteProfile} ->> 'logo')`,
    })
    .from(branches)
    .where(inArray(branches.id, branchIds));

export const member = read
  .route({
    method: 'GET',
    path: '/member/{membershipTypeId}/{id}',
    summary: 'Read a public organization member',
  })
  .input(z.object({ membershipTypeId: MemberType, id: recordId }))
  .output(
    Member.extend({
      coverCount: z.number(),
      socialLinks: z.array(MemberSocialLink),
      publicAnswers: PublicAnswers,
      branchAssociations: z.array(Branch),
    }),
  )
  .handler(async ({ input, context: { orgId } }) => {
    const { record, branchRows } = await withOrg(orgId, async (tx) => {
      const [application] = await tx
        .select({
          ...columns,
          ...mediaColumns,
          answers: applications.answers,
          branchIds: applications.branchIds,
        })
        .from(applications)
        .innerJoin(reviews, matchingReview)
        .where(and(eligible, eq(membershipTypeId, input.membershipTypeId), eq(id, input.id)))
        .limit(1);

      if (!application)
        throw new ORPCError('NOT_FOUND', { message: 'Member organization not found' });

      return {
        record: application,
        branchRows: application.branchIds.length
          ? await branchesFor(tx, application.branchIds)
          : [],
      };
    });

    const { answers, branchIds, logoReference, fileIds, ...publicFields } = record;

    const byId = new Map(
      (await publicBranchProfiles(orgId, branchRows)).map((branch) => [branch.id, branch]),
    );

    const branchAssociations = branchIds.flatMap((branchId) => {
      const branch = byId.get(branchId);

      if (!branch) return [];

      const { websiteProfile, ...fields } = branch;

      return [{ ...fields, logo: websiteProfile?.logo ?? null }];
    });

    return {
      ...publicFields,
      membershipTypeId: input.membershipTypeId,
      hasLogo: Boolean(memberImageReference(logoReference, fileIds)),
      coverCount: memberCoverReferences(answers?.profileCoverImages, fileIds).length,
      socialLinks: memberSocialLinks(answers),
      publicAnswers: publicAnswers(input.membershipTypeId, answers),
      branchAssociations,
    };
  });

export const memberPicture = read
  .route({
    method: 'GET',
    path: '/member-image/{id}/{slot}',
    summary: 'Read a public member image',
  })
  .input(z.object({ id: recordId, slot: MemberPictureSlot }))
  .output(z.object({ url: z.url({ protocol: /^https?$/ }) }))
  .handler(async ({ input, context: { orgId } }) => {
    const [row] = await withOrg(orgId, (tx) =>
      tx
        .select({
          ...mediaColumns,
          coverReferences: sql<unknown>`${applications.answers} -> 'profileCoverImages'`,
        })
        .from(applications)
        .innerJoin(reviews, matchingReview)
        .where(and(eligible, eq(id, input.id)))
        .limit(1),
    );

    if (!row) throw new ORPCError('NOT_FOUND', { message: 'Member image not found' });

    const reference =
      input.slot === 'logo'
        ? memberImageReference(row.logoReference, row.fileIds)
        : memberCoverReferences(row.coverReferences, row.fileIds)[Number(input.slot.slice(6))];

    const url = reference && (await resolveMemberImage(orgId, reference));

    if (!url) throw new ORPCError('NOT_FOUND', { message: 'Member image not found' });

    return { url };
  });
