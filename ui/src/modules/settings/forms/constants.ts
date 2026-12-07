import {
  REGISTRATION_MEMBERSHIP_TYPE_IDS,
  type RegistrationMembershipTypeId,
} from '@/contacts/useContacts.ts';
import type { RegistrationForm } from '@/registrationReview/forms/useRegistrationForms.ts';
import { PLUGIN } from '~/orpc.ts';

export const SETTINGS_PATH = `/${PLUGIN}/settings`;
export const FORMS_PATH = `${SETTINGS_PATH}/forms`;
export const BRANCH_MANAGERS_PATH = `${SETTINGS_PATH}/branch-managers`;

export const FORM_TYPES = [
  ...REGISTRATION_MEMBERSHIP_TYPE_IDS.company,
  ...REGISTRATION_MEMBERSHIP_TYPE_IDS.customer,
];

export const formsPath = (type: RegistrationMembershipTypeId) => `${FORMS_PATH}/${type}`;

export const LABEL_LIMIT = 300;
export const OPTION_LIMIT = 50;
export const CUSTOM_LIMIT = 50;
export const CUSTOM_GROUP_LIMIT = 20;
export const CUSTOM_TAB_LIMIT = 10;

export const EMPTY_FORM: RegistrationForm = { fields: {}, custom: [], order: {} };
