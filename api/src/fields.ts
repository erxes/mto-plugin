import type { PluginManifest } from '@erxes/core-contract';
import { PERMISSIONS } from '#/core.ts';
import { websiteRegistrations } from '#/db/schema.ts';

export const REGISTRATION_FIELDS_TYPE = 'mto.registration';

export const OBJECTS = [
  {
    type: REGISTRATION_FIELDS_TYPE,
    label: 'Membership applications',
    singularLabel: 'Membership application',
    icon: 'IconClipboardList',
    permission: PERMISSIONS.registrations.view,
    updatePermission: PERMISSIONS.registrations.manage,
    view: 'mto_registration_fields',
    fields: [
      {
        key: 'membership_type',
        label: 'Membership type',
        type: 'select',
        options: [...websiteRegistrations.membershipTypeId.enumValues],
      },
      { key: 'status', label: 'Status', type: 'select', options: ['draft', 'submitted'] },
      { key: 'company_name', label: 'Company name', type: 'text' },
      { key: 'first_name', label: 'First name', type: 'text' },
      { key: 'last_name', label: 'Last name', type: 'text' },
      { key: 'created_at', label: 'Created', type: 'date' },
    ],
  },
] satisfies NonNullable<PluginManifest['objects']>;
