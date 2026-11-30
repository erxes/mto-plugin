import type { DataExtensionField } from '@erxes/core-contract';
import { z } from 'zod';
import { core } from '#/core.ts';
import { MEMBERSHIP_TYPES, type MembershipTypeId, registrationFieldsType } from '#/fields.ts';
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
  groupCode: z.string().nullable(),
  groupLabel: z.string().nullable(),
});

type RegistrationField = z.infer<typeof RegistrationField>;

const registrationFields = async (orgId: string, membershipTypeId: MembershipTypeId) => {
  const client = core.forOrg(orgId);
  const recordType = registrationFieldsType(membershipTypeId);

  const [fields, groups] = await Promise.all([
    client.dataFields.list({ recordType }),
    client.dataFieldGroups.list({ recordType }),
  ]);

  const groupOf = new Map(groups.data.map((group) => [group.id, group]));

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
            groupCode: groupOf.get(field.groupId ?? '')?.code ?? null,
            groupLabel: groupOf.get(field.groupId ?? '')?.label ?? null,
          },
        ]
      : [];
  });
};

export const registrationForms = read
  .route({ method: 'GET', path: '/registration-forms' })
  .output(z.record(z.string(), z.array(RegistrationField)))
  .handler(async ({ context: { orgId } }) =>
    Object.fromEntries(
      await Promise.all(
        MEMBERSHIP_TYPES.map(
          async (membershipTypeId): Promise<[MembershipTypeId, RegistrationField[]]> => [
            membershipTypeId,
            await registrationFields(orgId, membershipTypeId).catch((error: unknown) => {
              logger.warn(
                { err: error, orgId, membershipTypeId },
                'registration fields unavailable for the website',
              );

              return [];
            }),
          ],
        ),
      ),
    ),
  );
