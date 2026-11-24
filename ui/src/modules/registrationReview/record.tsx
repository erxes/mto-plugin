import { IconClipboardList } from '@tabler/icons-react';
import type { TPanelRecordType } from 'erxes-ui';
import { lazy } from 'react';
import { APPLICATION_TYPE } from './types.ts';

const panels = () => import('./RegistrationReviewPanel.tsx');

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
};
