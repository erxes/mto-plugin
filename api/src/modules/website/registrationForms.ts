import { type DataExtensionField, groupApplies } from '@erxes/core-contract';
import { z } from 'zod';
import { core } from '#/core.ts';
import { websiteRegistrations } from '#/db/schema.ts';
import { REGISTRATION_FIELDS_TYPE } from '#/fields.ts';
import { logger } from '#/logger.ts';
import { read } from './contracts.ts';

const APPLICANT_TYPES = [
  'text',
  'longText',
  'number',
  'email',
  'phone',
  'url',
  'date',
  'boolean',
  'select',
  'multiSelect',
  'files',
] as const;

const ApplicantType = z.enum(APPLICANT_TYPES);

const applicantFills = ({ settings }: DataExtensionField) =>
  !settings.hidden &&
  settings.showInCreate !== false &&
  !settings.readOnly &&
  !settings.visibleTo?.length &&
  !settings.editableBy?.length;

const RegistrationField = z.object({
  id: z.string(),
  key: z.string(),
  label: z.string(),
  description: z.string().nullable(),
  type: ApplicantType,
  options: z.array(z.object({ value: z.string(), label: z.string() })),
  required: z.boolean(),
  visibleWhen: z.json().nullable(),
  hiddenWhen: z.json().nullable(),
  requiredWhen: z.json().nullable(),
});

const registrationFields = async (orgId: string) => {
  const client = core.forOrg(orgId);

  const [fields, groups] = await Promise.all([
    client.dataFields.list({ recordType: REGISTRATION_FIELDS_TYPE }),
    client.dataFieldGroups.list({ recordType: REGISTRATION_FIELDS_TYPE }),
  ]);

  const appliesTo = new Map(groups.data.map((group) => [group.id, group.appliesTo]));

  return fields.data.flatMap((field) => {
    const type = ApplicantType.safeParse(field.type);

    return type.success && applicantFills(field)
      ? [
          {
            id: field.id,
            key: field.key,
            label: field.label,
            description: field.description,
            type: type.data,
            options: field.options.map(({ value, label }) => ({ value, label })),
            required: field.settings.required ?? false,
            visibleWhen: field.settings.visibleWhen ?? null,
            hiddenWhen: field.settings.hiddenWhen ?? null,
            requiredWhen: field.settings.requiredWhen ?? null,
            appliesTo: appliesTo.get(field.groupId ?? '') ?? {},
          },
        ]
      : [];
  });
};

export const registrationForms = read
  .route({ method: 'GET', path: '/registration-forms' })
  .output(z.record(z.string(), z.array(RegistrationField)))
  .handler(async ({ context: { orgId } }) => {
    const fields = await registrationFields(orgId).catch((error: unknown) => {
      logger.warn({ err: error, orgId }, 'registration fields unavailable for the website');

      return [];
    });

    return Object.fromEntries(
      websiteRegistrations.membershipTypeId.enumValues.map((membershipTypeId) => [
        membershipTypeId,
        fields
          .filter((field) => groupApplies(field.appliesTo, { membership_type: [membershipTypeId] }))
          .map(({ appliesTo, ...field }) => field),
      ]),
    );
  });
