import { sql } from 'drizzle-orm';
import type { PluginManifest } from '@erxes/core-contract';
import { PLUGIN } from '#/config.ts';
import type { Tx } from '#/db/client.ts';

const RECORDS = {
  branch: { label: 'Branch', icon: 'IconSitemap', path: 'branches', scope: 'branch' },
  company: {
    label: 'Company registration',
    icon: 'IconBuilding',
    path: 'companies',
    scope: 'company',
  },
  customer: {
    label: 'Customer registration',
    icon: 'IconUsers',
    path: 'customers',
    scope: 'customer',
  },
  partner: { label: 'Partner', icon: 'IconHeartHandshake', path: 'partners', scope: 'partner' },
  job_offer: {
    label: 'Job offer',
    icon: 'IconBriefcase',
    path: 'job-offers',
    scope: 'job_offer',
  },
  category: { label: 'Category', icon: 'IconCategory', path: 'categories', scope: 'category' },
  event: { label: 'Event', icon: 'IconCalendarEvent', path: 'events', scope: 'event' },
  registration: {
    label: 'Membership application',
    icon: 'IconClipboardList',
    path: 'registrations',
    scope: 'registration',
  },
  tourist_arrival: {
    label: 'Tourist count',
    icon: 'IconUsers',
    path: 'tourist-statistics/counts',
    scope: 'tourist_statistics',
  },
  tourist_country: {
    label: 'Country',
    icon: 'IconWorld',
    path: 'tourist-statistics/countries',
    scope: 'tourist_statistics',
  },
};

const ACTIONS = ['created', 'updated', 'deleted'] as const;
const EVENT_ACTIONS = ['submitted', 'published', 'rejected'] as const;

interface ActivityEntry {
  record: keyof typeof RECORDS;
  recordId: string;
  name: string;
  action: (typeof ACTIONS)[number] | (typeof EVENT_ACTIONS)[number];
  summary?: string;
}

/** A branch's managers see its Activity tab too, so core asks `timelineAccess` for branches. */
const timelines = Object.entries(RECORDS).map(([id, record]) =>
  id === 'branch'
    ? { type: `${PLUGIN}.${id}`, label: record.label, recordAccess: true }
    : {
        type: `${PLUGIN}.${id}`,
        label: record.label,
        permission: `${PLUGIN}.${record.scope}.view`,
      },
);

const activityDefinitions = Object.entries(RECORDS).flatMap(([id, record]) =>
  (id === 'event' ? [...ACTIONS, ...EVENT_ACTIONS] : ACTIONS).map((action) => ({
    type: `${PLUGIN}.${id}.${action}`,
    label: `${record.label} ${action}`,
    icon: record.icon,
    record: record.label,
  })),
);

export const activityManifest = {
  timelines,
  activityTypes: activityDefinitions.map(({ type, label, icon }) => ({ type, label, icon })),
  events: activityDefinitions.map(({ type, label, record }) => ({
    type,
    label,
    record,
    fields: [
      { key: 'id', label: 'Record ID', type: 'text' },
      { key: 'name', label: 'Name', type: 'text' },
    ],
  })),
} satisfies Pick<PluginManifest, 'timelines' | 'activityTypes' | 'events'>;

export const recordActivity = async (
  tx: Tx,
  userId: string | null,
  { record, recordId, name, action, summary = `${RECORDS[record].label} ${action}` }: ActivityEntry,
) => {
  const entityType = `${PLUGIN}.${record}`;
  const link = `/${PLUGIN}/${RECORDS[record].path}/${encodeURIComponent(recordId)}`;

  await tx.execute(sql`select core_publish_event(
    current_setting('app.org_id'), ${PLUGIN}, ${`${entityType}.${action}`},
    ${JSON.stringify({ id: recordId, name })}::jsonb, null, null, ${summary}, ${link}, null,
    null, ${userId}, ${entityType}, ${recordId}, null)`);
};
