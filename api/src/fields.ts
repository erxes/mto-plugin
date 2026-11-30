import type { PluginManifest } from '@erxes/core-contract';
import { PERMISSIONS } from '#/core.ts';
import type { websiteRegistrations } from '#/db/schema.ts';
import { REGISTRATION_MEMBERSHIP_TYPE_IDS } from '#/db/schema.ts';

export type MembershipTypeId = (typeof websiteRegistrations.membershipTypeId.enumValues)[number];

export const MEMBERSHIP_TYPES = [
  ...REGISTRATION_MEMBERSHIP_TYPE_IDS.company,
  ...REGISTRATION_MEMBERSHIP_TYPE_IDS.customer,
] satisfies MembershipTypeId[];

const TYPES = {
  tour_operator: { label: 'Tour operator', icon: 'IconRoute' },
  tourist_camp: { label: 'Resort and tourist camp', icon: 'IconTent' },
  hotel: { label: 'Hotel', icon: 'IconBed' },
  local_community: { label: 'Community-based tourism operators and NGOs', icon: 'IconUsersGroup' },
  travel_agent: { label: 'Tour agent', icon: 'IconTicket' },
  tourism_service_org: { label: 'Tourism service organization', icon: 'IconBuildingStore' },
  tour_guide: { label: 'Tourist guide and interpreter', icon: 'IconMap2' },
  teacher: { label: 'Teachers and researchers', icon: 'IconSchool' },
  tourist_transport_driver: { label: 'Tourist transport driver', icon: 'IconSteeringWheel' },
} satisfies Record<MembershipTypeId, { label: string; icon: string }>;

export const registrationFieldsType = (membershipTypeId: MembershipTypeId) =>
  `mto.${membershipTypeId}` as const;

export const OBJECTS = MEMBERSHIP_TYPES.map((membershipTypeId) => ({
  type: registrationFieldsType(membershipTypeId),
  label: TYPES[membershipTypeId].label,
  singularLabel: TYPES[membershipTypeId].label,
  icon: TYPES[membershipTypeId].icon,
  permission: PERMISSIONS.registrations.view,
  updatePermission: PERMISSIONS.registrations.manage,
  view: `mto_${membershipTypeId}_fields`,
  fields: [
    { key: 'status', label: 'Status', type: 'select', options: ['draft', 'submitted'] },
    { key: 'company_name', label: 'Company name', type: 'text' },
    { key: 'first_name', label: 'First name', type: 'text' },
    { key: 'last_name', label: 'Last name', type: 'text' },
    { key: 'created_at', label: 'Created', type: 'date' },
  ],
})) satisfies NonNullable<PluginManifest['objects']>;
