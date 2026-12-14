import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import { withOrg } from '#/db/client.ts';
import {
  contactLinks,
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
import type { RegistrationCustomer } from '#/modules/registration/registrations.ts';
import { type Caller, NotConnected } from './calls.ts';

export class NoRegistration extends Error {}

export class WebsiteNotSet extends Error {}

export class NotAMember extends Error {}

const linkedRegistration = ({ orgId, linkId }: Caller) =>
  withOrg(orgId, async (tx) => {
    const [link] = await tx
      .select({
        status: contactLinks.status,
        contactType: contactLinks.contactType,
        contactId: contactLinks.contactId,
      })
      .from(contactLinks)
      .where(eq(contactLinks.id, linkId));

    if (link?.status !== 'connected') throw new NotConnected();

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
          isNotNull(applications.customerId),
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

export const linkedApplicant = async (caller: Caller): Promise<RegistrationCustomer> => {
  const registration = await linkedRegistration(caller);

  if (!registration?.customerId) throw new NoRegistration();

  return {
    orgId: caller.orgId,
    customerId: registration.customerId,
    registrationId: registration.id,
  };
};

export const activeMemberCompany = async (caller: Caller) => {
  const registration = await linkedRegistration(caller);

  if (!registration?.active) throw new NotAMember();

  return registration.contact;
};

export const formSession = async (caller: Caller) => {
  const { customerId, registrationId } = await linkedApplicant(caller);
  const { websiteUrl } = await workspaceSettings(caller.orgId);

  if (!websiteUrl) throw new WebsiteNotSet();

  const session = newFormSession(caller.orgId, customerId, registrationId);

  return {
    url: `${websiteUrl}/embed/registration#session=${session}`,
    expiresIn: FORM_SESSION_SECONDS,
  };
};
