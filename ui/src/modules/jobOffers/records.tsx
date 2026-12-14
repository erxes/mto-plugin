import { IconBriefcase, IconInbox } from '@tabler/icons-react';
import type { TPanelRecordType } from 'erxes-ui';
import { lazy } from 'react';
import { JOB_OFFER_TYPE } from './useJobOffers.ts';

const panel = () => import('./JobOfferPanel.tsx');

export const jobOfferRecords: TPanelRecordType = {
  contentType: JOB_OFFER_TYPE,
  title: 'Job offer',
  icon: IconBriefcase,
  detailPath: (id) => `/mto/job-offers/${encodeURIComponent(id)}`,
  activity: 'mto.job_offer',
  Title: lazy(async () => ({ default: (await panel()).JobOfferTitle })),
  Detail: lazy(async () => ({ default: (await panel()).JobOfferDetail })),
  New: lazy(async () => ({ default: (await panel()).JobOfferNew })),
  tabs: [
    {
      value: 'applications',
      label: 'Applications',
      icon: IconInbox,
      component: lazy(async () => ({
        default: (await import('./JobOfferApplications.tsx')).JobOfferApplications,
      })),
    },
  ],
};
