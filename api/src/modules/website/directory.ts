import { and, asc, eq, ilike, isNull, or, sql } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { withOrg } from '#/db/client.ts';
import { contacts } from '#/db/schema.ts';
import {
  BRANCH_CATEGORIES,
  BRANCH_RIGHTS,
  branchAcceptsMembership,
  branches as branchRows,
} from '#/modules/branches/schema.ts';
import { BranchWebsiteProfile } from '#/modules/branches/website-profile.ts';
import { publicBranchProfiles } from './branch-media.ts';
import { categories as categoryRows } from '#/modules/categories/schema.ts';
import { PARTNER_TYPES, partners as partnerRows } from '#/modules/partners/schema.ts';
import {
  pageInput,
  pageOf,
  pageOutput,
  queryBoolean,
  read,
  recordId,
  searchPattern,
  searchValue,
} from './contracts.ts';
import { publicImages } from './media.ts';

const Branch = createSelectSchema(branchRows, {
  websiteProfile: BranchWebsiteProfile.nullable(),
}).pick({
  id: true,
  name: true,
  category: true,
  rights: true,
  email: true,
  leaderName: true,
  leaderPhone: true,
  contactName: true,
  contactPhone: true,
  website: true,
  websiteProfile: true,
});

export const branches = read
  .route({ method: 'GET', path: '/branches' })
  .input(
    pageInput.extend({
      category: z.enum(BRANCH_CATEGORIES).optional(),
      rights: z.enum(BRANCH_RIGHTS).optional(),
      membershipTypeId: z.enum(contacts.membershipTypeId.enumValues).optional(),
      searchValue,
    }),
  )
  .output(pageOutput(Branch))
  .handler(async ({ input, context: { orgId } }) => {
    const {
      id,
      name,
      category,
      rights,
      email,
      leaderName,
      leaderPhone,
      contactName,
      contactPhone,
      website,
      websiteProfile,
    } = branchRows;

    const pattern = searchPattern(input.searchValue);

    const rows = await withOrg(orgId, (tx) =>
      tx
        .select({
          id,
          name,
          category,
          rights,
          email,
          leaderName,
          leaderPhone,
          contactName,
          contactPhone,
          website,
          websiteProfile,
        })
        .from(branchRows)
        .where(
          and(
            input.category ? eq(category, input.category) : undefined,
            input.rights ? eq(rights, input.rights) : undefined,
            input.membershipTypeId ? branchAcceptsMembership(input.membershipTypeId) : undefined,
            pattern
              ? or(
                  ilike(name, pattern),
                  ilike(email, pattern),
                  ilike(leaderName, pattern),
                  ilike(contactName, pattern),
                )
              : undefined,
            input.cursor
              ? sql`(${name}, ${id}) > (select name, id from ${branchRows} where id = ${input.cursor})`
              : undefined,
          ),
        )
        .orderBy(asc(name), asc(id))
        .limit(input.limit + 1),
    );

    const { items, nextCursor } = pageOf(rows, input.limit);

    return { items: await publicBranchProfiles(orgId, items), nextCursor };
  });

const Partner = createSelectSchema(partnerRows).pick({
  id: true,
  name: true,
  type: true,
  logo: true,
});

export const partners = read
  .route({ method: 'GET', path: '/partners' })
  .input(
    pageInput.extend({
      type: z.enum(PARTNER_TYPES).optional(),
      searchValue,
    }),
  )
  .output(pageOutput(Partner))
  .handler(async ({ input, context: { orgId } }) => {
    const { id, name, type, logo } = partnerRows;
    const pattern = searchPattern(input.searchValue);

    const rows = await withOrg(orgId, (tx) =>
      tx
        .select({ id, name, type, logo })
        .from(partnerRows)
        .where(
          and(
            input.type ? eq(type, input.type) : undefined,
            pattern ? ilike(name, pattern) : undefined,
            input.cursor
              ? sql`(${name}, ${id}) > (select name, id from ${partnerRows} where id = ${input.cursor})`
              : undefined,
          ),
        )
        .orderBy(asc(name), asc(id))
        .limit(input.limit + 1),
    );

    const { items, nextCursor } = pageOf(rows, input.limit);

    return { items: await publicImages(orgId, items, 'logo'), nextCursor };
  });

const Category = createSelectSchema(categoryRows).pick({
  id: true,
  nameEn: true,
  nameMn: true,
  logo: true,
  parentId: true,
});

export const publicCategory = eq(categoryRows.isActive, true);

export const categories = read
  .route({ method: 'GET', path: '/categories' })
  .input(pageInput.extend({ parentId: recordId.optional(), onlyTopLevel: queryBoolean }))
  .output(pageOutput(Category))
  .handler(async ({ input, context: { orgId } }) => {
    const { id, nameEn, nameMn, logo, parentId, createdAt } = categoryRows;

    const rows = await withOrg(orgId, (tx) =>
      tx
        .select({ id, nameEn, nameMn, logo, parentId })
        .from(categoryRows)
        .where(
          and(
            publicCategory,
            input.parentId ? eq(parentId, input.parentId) : undefined,
            input.onlyTopLevel && !input.parentId ? isNull(parentId) : undefined,
            input.cursor
              ? sql`(${createdAt}, ${id}) > (select created_at, id from ${categoryRows} where id = ${input.cursor} and ${publicCategory})`
              : undefined,
          ),
        )
        .orderBy(asc(createdAt), asc(id))
        .limit(input.limit + 1),
    );

    const { items, nextCursor } = pageOf(rows, input.limit);

    return { items: await publicImages(orgId, items, 'logo'), nextCursor };
  });
