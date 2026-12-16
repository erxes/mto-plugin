import { passCoreError } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { and, desc, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { recordActivity } from '#/activity.ts';
import { core } from '#/core.ts';
import { type Tx, withOrg } from '#/db/client.ts';
import { contacts, registrationReviews, websiteRegistrations } from '#/db/schema.ts';
import { type ContactCopy, customerCopy, isContact } from '#/modules/sync/copies.ts';
import { companyNameInUse, companyNameTaken, registerCompany } from './company.ts';
import type { StartRegistration } from './contracts.ts';

export interface RegistrationCustomer {
  orgId: string;
  customerId: string;
  registrationId?: string;
}

type RegistrationRow = typeof websiteRegistrations.$inferSelect;

export const isReady = (
  row: RegistrationRow | undefined,
): row is RegistrationRow & {
  contactId: string;
} => row?.contactId != null;

export const ownedBy = (customerId: string) =>
  and(eq(websiteRegistrations.customerId, customerId), isNull(websiteRegistrations.archivedAt));

export const ownedRegistrations = (tx: Tx, customerId: string) =>
  tx
    .select()
    .from(websiteRegistrations)
    .where(ownedBy(customerId))
    .orderBy(desc(websiteRegistrations.createdAt), desc(websiteRegistrations.id));

/**
 * Who reaches a registration: a website customer through their account, or a connected PMS or TMS
 * through its company's registration (`customerId` null; the connection code was checked).
 */
export type RegistrationCaller =
  | RegistrationCustomer
  | { orgId: string; customerId: null; registrationId: string };

const reachable = (customerId: string | null, registrationId?: string) => {
  if (customerId === null) {
    return registrationId
      ? and(eq(websiteRegistrations.id, registrationId), isNull(websiteRegistrations.archivedAt))
      : sql`false`;
  }

  return registrationId
    ? and(ownedBy(customerId), eq(websiteRegistrations.id, registrationId))
    : ownedBy(customerId);
};

export const ownedRegistration = async (
  tx: Tx,
  customerId: string | null,
  lock = false,
  registrationId?: string,
) => {
  const query = tx
    .select()
    .from(websiteRegistrations)
    .where(reachable(customerId, registrationId))
    .orderBy(desc(websiteRegistrations.createdAt), desc(websiteRegistrations.id))
    .limit(1);

  const [row] = await (lock ? query.for('update') : query);

  return row;
};

export const personalRegistrationId = (orgId: string, customerId: string) =>
  withOrg(orgId, async (tx) => {
    const [row] = await tx
      .select({ id: websiteRegistrations.id })
      .from(websiteRegistrations)
      .where(and(ownedBy(customerId), eq(websiteRegistrations.contactType, 'customer')));

    return row?.id;
  });

/** Staff rejected the submitted registration and placed no hold: its applicant may send it again. */
export const isRejected = async (tx: Tx, id: string) => {
  const [review] = await tx
    .select({ id: registrationReviews.id })
    .from(registrationReviews)
    .where(
      and(
        eq(registrationReviews.id, id),
        isNotNull(registrationReviews.rejectedAt),
        isNull(registrationReviews.holdStatus),
      ),
    );

  return review !== undefined;
};

/** The applicant may change a draft, or a registration staff rejected. */
export const applicantMayEdit = async (tx: Tx, row: RegistrationRow) =>
  row.status === 'draft' || isRejected(tx, row.id);

export const getRegistration = ({ orgId, customerId, registrationId }: RegistrationCaller) =>
  withOrg(orgId, async (tx) => {
    const row = await ownedRegistration(tx, customerId, false, registrationId);

    return { registration: isReady(row) ? row : null };
  });

export const ownedRegistrationNamed = (
  { orgId, customerId }: RegistrationCustomer,
  companyName: string | null,
) =>
  withOrg(orgId, async (tx) => {
    const [row] = await tx
      .select()
      .from(websiteRegistrations)
      .where(
        and(
          ownedBy(customerId),
          eq(websiteRegistrations.contactType, companyName === null ? 'customer' : 'company'),
          sql`lower(coalesce(${websiteRegistrations.companyName}, '')) = lower(${companyName ?? ''})`,
        ),
      );

    return row;
  });

const reservationOf = async (
  { orgId, customerId }: RegistrationCustomer,
  input: StartRegistration,
) => {
  const companyName = 'companyName' in input ? input.companyName : null;
  const contactType = companyName === null ? 'customer' : 'company';
  const findOwned = () => ownedRegistrationNamed({ orgId, customerId }, companyName);

  let existing = await findOwned();

  if (!existing && companyName && (await companyNameInUse(orgId, companyName))) {
    existing = await findOwned();

    if (!existing) throw companyNameTaken();
  }

  if (!existing) {
    await withOrg(orgId, (tx) =>
      tx
        .insert(websiteRegistrations)
        .values({
          id: crypto.randomUUID(),
          orgId,
          customerId,
          membershipTypeId: input.membershipTypeId,
          contactType,
          companyName,
          firstName: 'firstName' in input ? input.firstName : undefined,
          lastName: 'lastName' in input ? input.lastName : undefined,
        })
        .onConflictDoNothing(),
    );
  }

  const reserved = existing ?? (await findOwned());

  if (!reserved) throw new ORPCError('CONFLICT', { message: 'Start registration again' });

  if (reserved.membershipTypeId !== input.membershipTypeId) {
    throw new ORPCError('ALREADY_REGISTERED', {
      status: 409,
      message: 'You already chose a registration type or company',
      data: { membershipTypeId: reserved.membershipTypeId, companyName: reserved.companyName },
    });
  }

  return reserved;
};

const coreContact = async ({ orgId, customerId }: RegistrationCustomer, row: RegistrationRow) => {
  const client = core.forOrg(orgId);
  const profile = await client.customers.get({ id: customerId }).catch(passCoreError('customers'));

  if (profile.id !== customerId)
    throw new ORPCError('UNAUTHORIZED', { message: 'Sign in again to continue' });

  if (row.companyName) return registerCompany(orgId, profile, row.id, row.companyName);

  const firstName = row.firstName ?? undefined;
  const lastName = row.lastName ?? undefined;

  const customer =
    firstName || lastName
      ? await client.customers
          .update({ id: profile.id, firstName, lastName })
          .catch(passCoreError('customers'))
      : profile;

  return { id: customer.id, copy: customerCopy(customer) };
};

const linkRegistration = async (
  { orgId, customerId }: RegistrationCustomer,
  reserved: RegistrationRow,
  { id, copy }: { id: string; copy: ContactCopy },
) =>
  withOrg(orgId, async (tx) => {
    const current = await ownedRegistration(tx, customerId, false, reserved.id);

    if (current?.id !== reserved.id) {
      throw new ORPCError('CONFLICT', { message: 'Start registration again' });
    }

    if (isReady(current)) return { registration: current };

    const { contactType, membershipTypeId } = current;

    const [added] = await tx
      .insert(contacts)
      .values({
        ...copy,
        orgId,
        contactType,
        contactId: id,
        membershipTypeId,
        createdBy: 'website',
      })
      .onConflictDoNothing()
      .returning({ contactId: contacts.contactId });

    if (!added) {
      const [linked] = await tx
        .select({ membershipTypeId: contacts.membershipTypeId })
        .from(contacts)
        .where(isContact(contactType, id))
        .for('key share');

      if (linked?.membershipTypeId !== membershipTypeId) {
        throw new ORPCError('CONFLICT', { message: 'A different membership type already exists' });
      }
    }

    const locked = await ownedRegistration(tx, customerId, true, reserved.id);

    if (locked?.id !== reserved.id || (locked.contactId && locked.contactId !== id)) {
      throw new ORPCError('CONFLICT', { message: 'Start registration again' });
    }

    if (isReady(locked)) return { registration: locked };

    const [linkedApplication] = await tx
      .select({ id: websiteRegistrations.id })
      .from(websiteRegistrations)
      .where(
        and(
          eq(websiteRegistrations.contactType, contactType),
          eq(websiteRegistrations.contactId, id),
          isNull(websiteRegistrations.archivedAt),
        ),
      );

    if (linkedApplication) {
      throw new ORPCError('CONFLICT', { message: 'This contact already has an application' });
    }

    const [registration] = await tx
      .update(websiteRegistrations)
      .set({ contactId: id })
      .where(eq(websiteRegistrations.id, locked.id))
      .returning();

    if (!isReady(registration)) throw new ORPCError('INTERNAL_SERVER_ERROR');

    if (added) {
      await recordActivity(tx, null, {
        record: contactType,
        recordId: id,
        name: copy.name,
        action: 'created',
      });
    }

    return { registration };
  });

export const startRegistration = async (
  customer: RegistrationCustomer,
  input: StartRegistration,
) => {
  const reserved = await reservationOf(customer, input);

  if (isReady(reserved)) return { registration: reserved };

  return linkRegistration(customer, reserved, await coreContact(customer, reserved));
};
