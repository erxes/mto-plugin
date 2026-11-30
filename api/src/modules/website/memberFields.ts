import { sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { core } from '#/core.ts';
import { REGISTRATION_MEMBERSHIP_TYPE_IDS, websiteRegistrations } from '#/db/schema.ts';
import type { FieldValues } from '#/db/table.ts';
import { registrationFieldsType } from '#/fields.ts';
import { logger } from '#/logger.ts';

export const MemberType = z.enum(REGISTRATION_MEMBERSHIP_TYPE_IDS.company);

const { answers, companyName } = websiteRegistrations;

const answerText = (key: string) => sql<string | null>`case
  when jsonb_typeof(${answers} -> ${key}) = 'string'
    and ${answers} ->> ${key} not ilike '%/core/v1/files/%'
    then nullif(left(btrim(${answers} ->> ${key}), 2500), '')
end`;

const companyNameText = sql<string | null>`nullif(left(btrim(${companyName}), 200), '')`;

const namesMn = ['profileBusinessNameMn', 'legalEntityName', 'businessName', 'orgName'].map(
  answerText,
);

const namesEn = ['profileBusinessNameEn', 'legalEntityNameEn', 'businessNameEn'].map(answerText);

const firstNameOf = (names: SQL<string | null>[]) =>
  sql<string | null>`coalesce(${sql.join(names, sql`, `)})`;

export const publicNames = [...namesMn, ...namesEn, companyNameText];

export const profileFields = {
  name: firstNameOf(publicNames),
  profileBusinessNameMn: firstNameOf([...namesMn, companyNameText]),
  profileBusinessNameEn: firstNameOf(namesEn),
  profilePhone: answerText('profilePhone'),
  profileEmail: answerText('profileEmail'),
  profileWebsite: answerText('profileWebsite'),
  profileAddress: answerText('profileAddress'),
  profileCertificateNo: answerText('profileCertificateNo'),
  profileBundleTitle: answerText('profileBundleTitle'),
  profileDomain: answerText('profileDomain'),
};

const location = [
  'certificateCity',
  'certificateDistrict',
  'certificateKhoroo',
  'city',
  'district',
  'khoroo',
  'country',
];

const organization = [
  ...location,
  'legalEntityName',
  'legalEntityNameEn',
  'businessName',
  'businessNameEn',
  'registrationNumber',
  'activityCode',
  'establishedDate',
  'foreignInvestment',
  'shareholderCount',
];

const accommodation = [
  ...organization,
  'summerCapacity',
  'autumnCapacity',
  'springCapacity',
  'winterCapacity',
];

const answerKeys: Record<z.infer<typeof MemberType>, string[]> = {
  tour_operator: [...organization, 'legalEntityType', 'activityCategory', 'productTypes'],
  travel_agent: [...organization, 'legalEntityType', 'legalEntityLawType', 'activityCategory'],
  hotel: accommodation,
  tourist_camp: accommodation,
  local_community: [
    ...location,
    'establishedDate',
    'aimagTourismAssociation',
    'foreignInvestment',
    'activityCategory',
  ],
  tourism_service_org: [
    ...location,
    'orgName',
    'businessNameEn',
    'registrationNumber',
    'activityStartedAt',
    'hasForeignInvestment',
    'orgCategories',
    'openMonths',
    'capacity',
    'extraServices',
  ],
};

const Scalar = z.union([
  z
    .string()
    .trim()
    .min(1)
    .max(2500)
    .refine((value) => !/\/core\/v1\/files\//i.test(value)),
  z.number(),
  z.boolean(),
]);

export const PublicAnswers = z.record(z.string(), z.union([Scalar, z.array(Scalar)]));

export const publicAnswers = (
  membershipTypeId: z.infer<typeof MemberType>,
  raw: Record<string, unknown> | null,
) => {
  const picked: z.infer<typeof PublicAnswers> = {};

  for (const key of answerKeys[membershipTypeId]) {
    const value = raw?.[key];

    if (Array.isArray(value)) {
      picked[key] = value.slice(0, 100).flatMap((item: unknown) => {
        const result = Scalar.safeParse(item);

        return result.success ? [result.data] : [];
      });
    } else {
      const result = Scalar.safeParse(value);

      if (result.success) picked[key] = result.data;
    }
  }

  return picked;
};

export const fieldAnswers = async (
  orgId: string,
  membershipTypeId: z.infer<typeof MemberType>,
  customFields: FieldValues,
) => {
  const fields = await core
    .forOrg(orgId)
    .dataFields.list({ recordType: registrationFieldsType(membershipTypeId) })
    .then(({ data }) => data)
    .catch((error: unknown) => {
      logger.warn(
        { err: error, orgId, membershipTypeId },
        'member answers unavailable from Data model',
      );

      return [];
    });

  return Object.fromEntries(
    fields.flatMap((field) =>
      field.id in customFields ? [[field.key, customFields[field.id]] as const] : [],
    ),
  );
};
