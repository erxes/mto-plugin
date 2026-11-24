import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { contacts, websiteRegistrations as applications } from '#/db/schema.ts';
import { registrationReviews as reviews } from './schema.ts';

export const RegistrationStatus = z.enum([
  'draft',
  'admin_pending',
  'ceo_pending',
  'payment_pending',
  'active',
  'expired',
  'materials_ended',
  'suspended',
  'rejected',
  'archived',
]);

export const RegistrationPaymentStatus = z.enum(reviews.paymentStatus.enumValues);

export const RegistrationStaffStatus = z.enum([
  'active',
  'expired',
  'materials_ended',
  'pending',
  'suspended',
]);

export const registrationStatus = sql<z.infer<typeof RegistrationStatus>>`case
  when ${applications.archivedAt} is not null then 'archived'
  when ${applications.status} = 'draft' then 'draft'
  when ${reviews.holdStatus} is not null then ${reviews.holdStatus}
  when ${reviews.rejectedAt} is not null then 'rejected'
  when ${reviews.adminApprovedAt} is null then 'admin_pending'
  when ${reviews.ceoApprovedAt} is null then 'ceo_pending'
  when ${reviews.paymentStatus} = 'unpaid' then 'payment_pending'
  when ${reviews.membershipValidUntil} < now() then 'expired'
  else 'active'
end`;

export const registrationStaffStatus = sql<z.infer<typeof RegistrationStaffStatus> | null>`case
  when ${applications.id} is null or ${applications.archivedAt} is not null or ${applications.status} = 'draft' then null
  when ${reviews.holdStatus} is not null then ${reviews.holdStatus}
  when ${reviews.manualStatus} is not null then ${reviews.manualStatus}
  else case ${registrationStatus}
    when 'active' then 'active'
    when 'expired' then 'expired'
    else 'pending'
  end
end`;

export const registrationAnswer = (key: string) => sql<string | null>`case
  when jsonb_typeof(${applications.answers} -> ${key}) = 'string'
    then nullif(btrim(${applications.answers} ->> ${key}), '')
end`;

export const registrationDisplayName = sql<string>`coalesce(
  ${registrationAnswer('profileBusinessNameMn')},
  nullif(${contacts.name}, ''),
  nullif(${applications.companyName}, ''),
  concat_ws(' ', ${applications.firstName}, ${applications.lastName})
)`;

/** The answers that name a registration, its business or its people; a group reads as one name. */
const NAME_ANSWERS = [
  ['profileBusinessNameMn'],
  ['profileBusinessNameEn'],
  ['legalEntityName'],
  ['legalEntityNameEn'],
  ['businessName'],
  ['businessNameEn'],
  ['orgName'],
  ['contactName'],
  ['tourOperatorNames'],
  ['lastName', 'firstName'],
  ['ownerLastName', 'ownerName'],
];

const staffNames = sql<string | null>`(
  select string_agg(staff ->> 'name', chr(10))
  from jsonb_array_elements(case
    when jsonb_typeof(${applications.answers} -> 'staff') = 'array'
      then ${applications.answers} -> 'staff'
  end) as staff
)`;

/** Every name a registration goes by, one per line, for search. */
export const registrationNames = sql<string>`concat_ws(chr(10),
  ${registrationDisplayName},
  ${contacts.name},
  ${applications.companyName},
  concat_ws(' ', ${applications.lastName}, ${applications.firstName}),
  ${sql.join(
    NAME_ANSWERS.map(
      (keys) => sql`concat_ws(' ', ${sql.join(keys.map(registrationAnswer), sql`, `)})`,
    ),
    sql`, `,
  )},
  ${staffNames}
)`;

export const profileBundleTitle = sql<
  string | null
>`coalesce(${registrationAnswer('profileBundleTitle')}, ${registrationAnswer('profileBundleName')})`;

export const profileDomain = registrationAnswer('profileDomain');

export const paymentStatus = sql<
  z.infer<typeof RegistrationPaymentStatus>
>`coalesce(${reviews.paymentStatus}, 'unpaid')`;

export const contactApplicationLink = and(
  eq(contacts.contactType, applications.contactType),
  eq(contacts.contactId, applications.contactId),
);

export const registrationReviewLink = eq(applications.id, reviews.id);
