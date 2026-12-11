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
    when 'payment_pending' then 'active'
    when 'expired' then 'expired'
    else 'pending'
  end
end`;

export const registrationAnswer = (key: string) => sql<string | null>`case
  when jsonb_typeof(${applications.answers} -> ${key}) = 'string'
    then nullif(btrim(${applications.answers} ->> ${key}), '')
end`;

const personName = sql<string | null>`case
  when ${applications.contactType} = 'customer' then nullif(
    concat_ws(' ', ${registrationAnswer('lastName')}, ${registrationAnswer('firstName')}), ''
  )
end`;

export const registrationDisplayName = sql<string>`coalesce(
  ${personName},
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

const staffAnswers = (key: string) => sql<string | null>`(
  select string_agg(nullif(btrim(staff ->> ${key}), ''), chr(10))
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
  ${staffAnswers('name')}
)`;

export const registrationEmail = sql<
  string | null
>`coalesce(${registrationAnswer('profileEmail')}, nullif(${contacts.email}, ''), ${registrationAnswer('email')}, ${registrationAnswer('contactEmail')})`;

export const registrationPhone = sql<
  string | null
>`coalesce(${registrationAnswer('profilePhone')}, nullif(${contacts.phone}, ''), ${registrationAnswer('phone')}, ${registrationAnswer('phoneNumber')}, ${registrationAnswer('contactPhone')}, ${registrationAnswer('ownerPhone')})`;

const EMAIL_ANSWERS = ['profileEmail', 'email', 'contactEmail'];

const PHONE_ANSWERS = ['profilePhone', 'phone', 'phoneNumber', 'contactPhone', 'ownerPhone'];

const answerLines = (keys: string[]) => sql.join(keys.map(registrationAnswer), sql`, `);

export const registrationEmails = sql<string>`concat_ws(chr(10),
  nullif(btrim(${contacts.email}), ''),
  ${answerLines(EMAIL_ANSWERS)}
)`;

export const registrationPhones = sql<string>`concat_ws(chr(10),
  nullif(btrim(${contacts.phone}), ''),
  ${answerLines(PHONE_ANSWERS)},
  ${staffAnswers('phone')}
)`;

export const profileBundleTitle = sql<
  string | null
>`coalesce(${registrationAnswer('profileBundleTitle')}, ${registrationAnswer('profileBundleName')})`;

export const profileDomain = registrationAnswer('profileDomain');

export const contactPersonPhone = sql<
  string | null
>`coalesce(${registrationAnswer('contactPhone')}, ${registrationAnswer('ownerPhone')})`;

export const contactPersonEmail = sql<
  string | null
>`coalesce(${registrationAnswer('contactPersonEmail')}, ${registrationAnswer('contactEmail')})`;

export const paymentStatus = sql<
  z.infer<typeof RegistrationPaymentStatus>
>`coalesce(${reviews.paymentStatus}, 'unpaid')`;

export const contactApplicationLink = and(
  eq(contacts.contactType, applications.contactType),
  eq(contacts.contactId, applications.contactId),
);

export const registrationReviewLink = eq(applications.id, reviews.id);
