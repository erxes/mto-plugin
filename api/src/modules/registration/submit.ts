import { isDeepStrictEqual } from 'node:util';
import { ORPCError } from '@orpc/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { recordActivity } from '#/activity.ts';
import { withOrg } from '#/db/client.ts';
import { contacts, registrationReviews, websiteRegistrations } from '#/db/schema.ts';
import { assertBranchEligibility } from '#/modules/branches/branches.ts';
import { checkProperties } from '#/modules/registrationReview/properties.ts';
import { resetDecisions } from '#/modules/registrationReview/staffStatus.ts';
import { isContact } from '#/modules/sync/copies.ts';
import type { SubmitRegistration } from './contracts.ts';
import { assertOwnedFiles, registrationFileValues } from './files.ts';
import {
  isReady,
  isRejected,
  ownedRegistration,
  type RegistrationCustomer,
} from './registrations.ts';

const FileList = z.array(z.object({ id: z.string() }));

const noRegistration = () =>
  new ORPCError('NOT_FOUND', { message: 'Start a registration before submitting' });

const checkedFields = async (
  { orgId, customerId }: RegistrationCustomer,
  input: SubmitRegistration,
) => {
  if (!input.customFields) return undefined;

  const current = await withOrg(orgId, (tx) => ownedRegistration(tx, customerId));

  if (!isReady(current)) throw noRegistration();

  const values = await checkProperties(orgId, {
    membershipTypeId: current.membershipTypeId,
    current: current.customFields,
    patch: await registrationFileValues(orgId, input.customFields, current.fileIds),
    create: true,
  });

  const owned = new Set(current.fileIds);

  const files = Object.values(values).flatMap((value) => {
    const parsed = FileList.safeParse(value);

    return parsed.success ? parsed.data.map(({ id }) => id) : [];
  });

  if (files.some((id) => !owned.has(id))) {
    throw new ORPCError('BAD_REQUEST', {
      message: 'One of the files belongs to another registration',
    });
  }

  return values;
};

export const submitRegistration = async (
  customer: RegistrationCustomer,
  input: SubmitRegistration,
) => {
  const { orgId, customerId } = customer;
  const customFields = await checkedFields(customer, input);

  return withOrg(orgId, async (tx) => {
    const current = await ownedRegistration(tx, customerId);

    if (!isReady(current)) throw noRegistration();

    const contactWhere = isContact(current.contactType, current.contactId);

    const [contact] = await tx
      .select({ name: contacts.name, branchId: contacts.branchId })
      .from(contacts)
      .where(contactWhere)
      .for('update');

    const row = await ownedRegistration(tx, customerId, true);

    if (!contact || !isReady(row) || current.contactId !== row.contactId || current.id !== row.id) {
      throw noRegistration();
    }

    const branchIds =
      input.branchIds ??
      (input.branchId === undefined ? row.branchIds : input.branchId ? [input.branchId] : []);

    const resubmit = row.status === 'submitted' && (await isRejected(tx, row.id));

    if (row.status === 'submitted' && !resubmit) {
      if (
        !isDeepStrictEqual(row.answers, input.answers) ||
        !isDeepStrictEqual(row.customFields, customFields ?? row.customFields) ||
        !isDeepStrictEqual(row.branchIds, branchIds)
      ) {
        throw new ORPCError('CONFLICT', { message: 'This registration was already submitted' });
      }

      return { registration: row };
    }

    assertOwnedFiles(input.answers, row.fileIds);

    if (input.branchIds !== undefined || input.branchId !== undefined) {
      const existingIds = contact.branchId ? [...row.branchIds, contact.branchId] : row.branchIds;
      await assertBranchEligibility(tx, branchIds, row.membershipTypeId, existingIds);
      await tx
        .update(contacts)
        .set({ branchId: branchIds[0] ?? null })
        .where(contactWhere);
    }

    const [registration] = await tx
      .update(websiteRegistrations)
      .set({ status: 'submitted', answers: input.answers, customFields, branchIds })
      .where(eq(websiteRegistrations.id, row.id))
      .returning();

    if (!isReady(registration)) throw new ORPCError('INTERNAL_SERVER_ERROR');

    if (resubmit) {
      await tx
        .update(registrationReviews)
        .set(resetDecisions)
        .where(eq(registrationReviews.id, row.id));
    }

    const summary = resubmit
      ? 'Registration resubmitted after rejection'
      : 'Registration submitted';

    await recordActivity(tx, null, {
      record: row.contactType,
      recordId: row.contactId,
      name: contact.name,
      action: 'updated',
      summary,
    });

    await recordActivity(tx, null, {
      record: 'registration',
      recordId: row.id,
      name: contact.name,
      action: resubmit ? 'updated' : 'created',
      summary,
    });

    return { registration };
  });
};
