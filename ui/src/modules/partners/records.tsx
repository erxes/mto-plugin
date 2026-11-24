import { IconHeartHandshake } from '@tabler/icons-react';
import type { TPanelRecordType } from 'erxes-ui';
import { lazy } from 'react';
import { PARTNER_TYPE } from './usePartners.ts';

const panel = () => import('./PartnerPanel.tsx');

export const partnerRecords: TPanelRecordType = {
  contentType: PARTNER_TYPE,
  title: 'Partner',
  icon: IconHeartHandshake,
  detailPath: (id) => `/mto/partners/${encodeURIComponent(id)}`,
  activity: 'mto.partner',
  Title: lazy(async () => ({ default: (await panel()).PartnerTitle })),
  Detail: lazy(async () => ({ default: (await panel()).PartnerDetail })),
  New: lazy(async () => ({ default: (await panel()).PartnerNew })),
};
