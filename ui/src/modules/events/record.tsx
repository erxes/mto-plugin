import { IconCalendarEvent } from '@tabler/icons-react';
import type { TPanelRecordType } from 'erxes-ui';
import { lazy } from 'react';
import { EVENT_TYPE } from './useEvents.ts';

const panel = () => import('./EventPanel.tsx');

export { EVENT_TYPE };

export const eventRecord: TPanelRecordType = {
  contentType: EVENT_TYPE,
  title: 'Event',
  icon: IconCalendarEvent,
  detailPath: (id) => `/mto/events/${encodeURIComponent(id)}`,
  Title: lazy(async () => ({ default: (await panel()).EventTitle })),
  Actions: lazy(async () => ({ default: (await panel()).EventActions })),
  Detail: lazy(async () => ({ default: (await panel()).EventDetail })),
  New: lazy(async () => ({ default: (await panel()).EventNew })),
  activity: 'mto.event',
};
