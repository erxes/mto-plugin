import { IconClipboardList } from '@tabler/icons-react';
import type { TFieldGroupLimit, TPanelRecordType } from 'erxes-ui';
import { lazy } from 'react';
import { getI18n } from 'react-i18next';
import { registrationTypeLabels } from '@/contacts/useContacts.ts';
import { orpc, PLUGIN } from '~/orpc.ts';
import { APPLICATION_TYPE } from './types.ts';

const panels = () => import('./RegistrationReviewPanel.tsx');

const membershipTypes: TFieldGroupLimit = {
  key: 'membership_type',
  label: 'Membership types',
  options: {
    queryKey: [PLUGIN, 'field-group-limits', 'membership_type'],
    queryFn: () =>
      Object.entries(registrationTypeLabels(getI18n().getFixedT(null, PLUGIN))).map(
        ([value, label]) => ({ value, label }),
      ),
  },
};

export const registrationReviewRecord: TPanelRecordType = {
  contentType: APPLICATION_TYPE,
  title: 'Membership application',
  icon: IconClipboardList,
  detailPath: (id) => `/mto/registrations/${encodeURIComponent(id)}`,
  Title: lazy(async () => ({ default: (await panels()).RegistrationTitle })),
  Actions: lazy(async () => ({
    default: (await import('./RegistrationHeaderActions.tsx')).RegistrationHeaderActions,
  })),
  Detail: lazy(async () => ({ default: (await panels()).RegistrationDetail })),
  New: lazy(async () => ({
    default: (await import('./RegistrationAnswerForm.tsx')).RegistrationNew,
  })),
  activity: 'mto.registration',
  dataFields: {
    type: 'mto.registration',
    values: (id) => orpc.registrations.properties.queryOptions({ input: { id } }),
    save: (id, patch) => orpc.registrations.setProperties.call({ id, patch }),
    limits: [membershipTypes],
    appliesTo: (id) => ({
      queryKey: [...orpc.registrations.get.queryKey({ input: { id } }), 'applies-to'],
      queryFn: async ({ signal }) => {
        const registration = await orpc.registrations.get.call({ id }, { signal });

        return { membership_type: [registration.membershipTypeId] };
      },
    }),
  },
};
