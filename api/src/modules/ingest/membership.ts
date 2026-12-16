import { ORPCError } from '@orpc/server';
import { and, eq, isNull } from 'drizzle-orm';
import { type Tx, withOrg } from '#/db/client.ts';
import {
  contactLinks,
  contacts,
  REGISTRATION_MEMBERSHIP_TYPE_IDS,
  registrationReviews as reviews,
  websiteRegistrations as applications,
} from '#/db/schema.ts';
import {
  registrationReviewLink,
  registrationStaffStatus,
  registrationStatus,
} from '#/modules/registrationReview/listFields.ts';
import { FORM_SESSION_SECONDS, newFormSession } from '#/modules/workspaces/formSession.ts';
import { workspaceSettings } from '#/modules/workspaces/partner.ts';
import type { RegistrationCaller } from '#/modules/registration/registrations.ts';
import { isContact } from '#/modules/sync/copies.ts';
import { type Caller, NotConnected } from './calls.ts';

export class NoRegistration extends Error {}

export class WebsiteNotSet extends Error {}

export class NotAMember extends Error {}

/** The company the code connects; `lock` keeps the link from changing until the transaction ends. */
const connectedLink = async (tx: Tx, linkId: string, lock = false) => {
  const query = tx
    .select({
      status: contactLinks.status,
      contactType: contactLinks.contactType,
      contactId: contactLinks.contactId,
    })
    .from(contactLinks)
    .where(eq(contactLinks.id, linkId));

  const [link] = await (lock ? query.for('share') : query);

  if (link?.status !== 'connected') throw new NotConnected();

  return link;
};

/**
 * The connected company's registration, whoever started it: the owner on the website, MTO's
 * staff, or the company in its PMS or TMS. The connection, not a website account, reaches it.
 */
const linkedRegistration = ({ orgId, linkId }: Caller) =>
  withOrg(orgId, async (tx) => {
    const link = await connectedLink(tx, linkId);

    const [row] = await tx
      .select({
        id: applications.id,
        customerId: applications.customerId,
        staffStatus: registrationStaffStatus,
        status: registrationStatus,
        manualStatus: reviews.manualStatus,
        validUntil: reviews.membershipValidUntil,
      })
      .from(applications)
      .leftJoin(reviews, registrationReviewLink)
      .where(
        and(
          eq(applications.contactType, link.contactType),
          eq(applications.contactId, link.contactId),
          isNull(applications.archivedAt),
        ),
      );

    if (!row) return null;

    const { staffStatus, status, manualStatus, ...rest } = row;
    const paid = status === 'active' || manualStatus === 'active';

    return {
      ...rest,
      contact: { contactType: link.contactType, contactId: link.contactId },
      status: staffStatus === 'active' && !paid ? 'payment_pending' : staffStatus,
      active: staffStatus === 'active' && paid,
    };
  });

export const linkMembership = async (caller: Caller) => {
  const registration = await linkedRegistration(caller);

  return {
    active: registration?.active ?? false,
    status: registration?.status ?? null,
    validUntil: registration?.validUntil?.toISOString() ?? null,
  };
};

export const linkedApplicant = async (caller: Caller): Promise<RegistrationCaller> => {
  const registration = await linkedRegistration(caller);

  if (!registration) throw new NoRegistration();

  return { orgId: caller.orgId, customerId: null, registrationId: registration.id };
};

/**
 * Starts the connected company's registration as a draft, of the membership type MTO gave the
 * company, unless it has one: a company connected with a code MTO made by hand fills its form in
 * its PMS or TMS, as a center that pasted its network code lists itself from its own workspace.
 */
export const startLinkedRegistration = ({ orgId, linkId }: Caller) =>
  withOrg(orgId, async (tx) => {
    const link = await connectedLink(tx, linkId, true);

    const [contact] = await tx
      .select({ name: contacts.name, membershipTypeId: contacts.membershipTypeId })
      .from(contacts)
      .where(isContact(link.contactType, link.contactId));

    if (!contact) throw new NotConnected();

    const types: readonly string[] = REGISTRATION_MEMBERSHIP_TYPE_IDS[link.contactType];

    if (!types.includes(contact.membershipTypeId)) {
      throw new ORPCError('BAD_REQUEST', {
        message: "MTO has no registration form for this company's membership type",
      });
    }

    await tx
      .insert(applications)
      .values({
        id: crypto.randomUUID(),
        orgId,
        contactType: link.contactType,
        contactId: link.contactId,
        membershipTypeId: contact.membershipTypeId,
        companyName: link.contactType === 'company' ? contact.name : null,
      })
      .onConflictDoNothing();
  });

export const activeMemberCompany = async (caller: Caller) => {
  const registration = await linkedRegistration(caller);

  if (!registration?.active) throw new NotAMember();

  return registration.contact;
};

export const formSession = async (caller: Caller) => {
  const registration = await linkedRegistration(caller);

  if (!registration?.customerId) throw new NoRegistration();

  const { websiteUrl } = await workspaceSettings(caller.orgId);

  if (!websiteUrl) throw new WebsiteNotSet();

  const session = newFormSession(caller.orgId, registration.customerId, registration.id);

  return {
    url: `${websiteUrl}/embed/registration#session=${session}`,
    expiresIn: FORM_SESSION_SECONDS,
  };
};
