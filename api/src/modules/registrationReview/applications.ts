import { isDeepStrictEqual } from 'node:util';
import { ORPCError } from '@orpc/server';
import { and, asc, eq, inArray, or } from 'drizzle-orm';
import { z } from 'zod';
import { recordActivity } from '#/activity.ts';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { CONTACT_TYPES, contacts, websiteRegistrations as applications } from '#/db/schema.ts';
import { assertBranchEligibility } from '#/modules/branches/branches.ts';
import { branchAcceptsMembership, branches } from '#/modules/branches/schema.ts';
import { RegistrationAnswers, RegistrationBranches } from '#/modules/registration/contracts.ts';
import { isContact, type ContactType } from '#/modules/sync/copies.ts';
import { reads, writes } from '#/orpc.ts';
import { profilePatch } from './profile.ts';
import { registrationReviews as reviews } from './schema.ts';
import { claimRegistrationUploads } from './uploadClaims.ts';

const manage = writes(PERMISSIONS.registrations.manage);
const identifier = z.string().trim().min(1).max(200);
const result = z.object({ id: identifier });

const AnswerInput = z.strictObject({
  answers: RegistrationAnswers,
  branchIds: RegistrationBranches.optional(),
});

const declinesBranches = ({ branchAssociationJoin }: Record<string, unknown>) =>
  branchAssociationJoin === 'No' ||
  (Array.isArray(branchAssociationJoin) && branchAssociationJoin.includes('No'));

const lockContact = async (tx: Tx, contactType: ContactType, contactId: string) => {
  const [contact] = await tx
    .select()
    .from(contacts)
    .where(isContact(contactType, contactId))
    .for('update');

  if (!contact) throw new ORPCError('NOT_FOUND', { message: 'MTO contact not found' });

  return contact;
};

const assignBranches = async (
  tx: Tx,
  contact: typeof contacts.$inferSelect,
  membershipTypeId: string,
  selected: string[],
  existing: string[],
) => {
  const currentIds = contact.branchId ? [...existing, contact.branchId] : existing;

  await assertBranchEligibility(tx, selected, membershipTypeId, currentIds);
  await tx
    .update(contacts)
    .set({ branchId: selected[0] ?? null })
    .where(isContact(contact.contactType, contact.contactId));
};

const unavailable = () =>
  new ORPCError('NOT_FOUND', { message: 'Registration application not found' });

const create = manage
  .route({
    summary:
      'Submit a registration application for an MTO contact on their behalf, and set its branches',
  })
  .input(AnswerInput.extend({ contactType: z.enum(CONTACT_TYPES), contactId: identifier }))
  .output(result)
  .handler(async ({ input, context: { tx, member } }) => {
    const { contactType, contactId, answers } = input;
    const contact = await lockContact(tx, contactType, contactId);
    const decline = declinesBranches(answers);

    const branchIds = decline
      ? []
      : (input.branchIds ?? (contact.branchId ? [contact.branchId] : []));

    const [existing] = await tx
      .select()
      .from(applications)
      .where(and(eq(applications.contactType, contactType), eq(applications.contactId, contactId)));

    if (existing) {
      if (
        !existing.archivedAt &&
        existing.customerId === null &&
        existing.status === 'submitted' &&
        isDeepStrictEqual(existing.answers, answers) &&
        isDeepStrictEqual(existing.branchIds, branchIds)
      ) {
        return { id: existing.id };
      }

      throw new ORPCError('CONFLICT', { message: 'This contact already has an application' });
    }

    const fileIds = await claimRegistrationUploads(
      tx,
      { purpose: 'create', contactType, contactId },
      member.userId,
      answers,
      { answers: null, fileIds: [] },
    );

    if (decline || input.branchIds !== undefined)
      await assignBranches(tx, contact, contact.membershipTypeId, branchIds, []);

    const id = crypto.randomUUID();

    await tx.insert(applications).values({
      id,
      orgId: member.orgId,
      contactType,
      contactId,
      membershipTypeId: contact.membershipTypeId,
      companyName: contactType === 'company' ? contact.name : null,
      status: 'submitted',
      answers,
      branchIds,
      fileIds,
    });
    await recordActivity(tx, member.userId, {
      record: 'registration',
      recordId: id,
      name: contact.name,
      action: 'created',
      summary: 'Registration submitted by staff',
    });

    return { id };
  });

const updateAnswers = manage
  .route({
    summary: 'Edit the answers and branches of a submitted application that awaits admin approval',
  })
  .input(AnswerInput.extend({ id: identifier }))
  .output(result)
  .handler(async ({ input: { id, answers, branchIds: selected }, context: { tx, member } }) => {
    const branchIds = declinesBranches(answers) ? [] : selected;
    const [current] = await tx.select().from(applications).where(eq(applications.id, id));

    if (!current?.contactId || current.archivedAt) throw unavailable();

    const contact = await lockContact(tx, current.contactType, current.contactId);

    const [application] = await tx
      .select()
      .from(applications)
      .where(eq(applications.id, id))
      .for('update');

    if (application?.contactId !== contact.contactId || application.archivedAt) throw unavailable();

    const [review] = await tx
      .select({ approvedAt: reviews.adminApprovedAt, invoiceKey: reviews.joiningInvoiceKey })
      .from(reviews)
      .where(eq(reviews.id, id));

    if (application.status !== 'submitted' || review?.approvedAt || review?.invoiceKey) {
      throw new ORPCError('CONFLICT', {
        message: 'Only submitted applications awaiting admin approval can be edited by staff',
      });
    }

    if (
      isDeepStrictEqual(application.answers, answers) &&
      (branchIds === undefined ||
        (isDeepStrictEqual(application.branchIds, branchIds) &&
          contact.branchId === (branchIds[0] ?? null)))
    ) {
      return { id };
    }

    const fileIds = await claimRegistrationUploads(
      tx,
      { purpose: 'answers', id },
      member.userId,
      answers,
      application,
    );

    if (branchIds !== undefined)
      await assignBranches(
        tx,
        contact,
        application.membershipTypeId,
        branchIds,
        application.branchIds,
      );

    await tx
      .update(applications)
      .set({ answers, branchIds, fileIds })
      .where(eq(applications.id, id));
    await recordActivity(tx, member.userId, {
      record: 'registration',
      recordId: id,
      name: contact.name,
      action: 'updated',
      summary: 'Registration answers updated by staff',
    });

    return { id };
  });

const updateProfile = manage
  .route({
    summary: "Edit the public profile fields of an admin-approved organization's application",
  })
  .input(z.strictObject({ id: identifier, profile: RegistrationAnswers }))
  .output(result)
  .handler(async ({ input: { id, profile }, context: { tx, member } }) => {
    const patch = profilePatch(profile);

    const [application] = await tx
      .select()
      .from(applications)
      .where(eq(applications.id, id))
      .for('update');

    if (!application || application.archivedAt) throw unavailable();

    const [review] = await tx
      .select({ approvedAt: reviews.adminApprovedAt })
      .from(reviews)
      .where(eq(reviews.id, id));

    if (
      application.contactType !== 'company' ||
      application.status !== 'submitted' ||
      !review?.approvedAt
    ) {
      throw new ORPCError('CONFLICT', {
        message: 'An approved organization application is required for profile edits',
      });
    }

    const answers = { ...application.answers, ...patch };

    if (isDeepStrictEqual(application.answers, answers)) return { id };

    const fileIds = await claimRegistrationUploads(
      tx,
      { purpose: 'profile', id },
      member.userId,
      patch,
      application,
    );

    await tx.update(applications).set({ answers, fileIds }).where(eq(applications.id, id));
    await recordActivity(tx, member.userId, {
      record: 'registration',
      recordId: id,
      name: application.companyName ?? id,
      action: 'updated',
      summary: 'Public registration profile updated by staff',
    });

    return { id };
  });

const branchOptions = reads(PERMISSIONS.registrations.view)
  .route({
    method: 'GET',
    summary: 'List the branches that accept a membership type, plus any given branch ids, by name',
  })
  .input(
    z.object({
      membershipTypeId: z.enum(contacts.membershipTypeId.enumValues),
      branchIds: RegistrationBranches.optional(),
    }),
  )
  .output(z.array(z.object({ id: identifier, name: z.string() })))
  .handler(({ input, context: { tx } }) =>
    tx
      .select({ id: branches.id, name: branches.name })
      .from(branches)
      .where(
        or(
          branchAcceptsMembership(input.membershipTypeId),
          input.branchIds?.length ? inArray(branches.id, input.branchIds) : undefined,
        ),
      )
      .orderBy(asc(branches.name), asc(branches.id)),
  );

export const registrationReviewApplications = {
  branchOptions,
  create,
  updateAnswers,
  updateProfile,
};
