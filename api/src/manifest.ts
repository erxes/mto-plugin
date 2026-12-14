import type { PluginManifest } from '@erxes/core-contract';
import { activityManifest } from '#/activity.ts';
import { config } from '#/config.ts';
import { PERMISSIONS } from '#/core.ts';
import { manifestJobs } from '#/jobs.ts';

const registrationActions = [
  PERMISSIONS.companies,
  PERMISSIONS.customers,
  PERMISSIONS.registrations,
].flatMap(({ view, manage }) => [view, manage]);

const contentActions = [
  PERMISSIONS.branches,
  PERMISSIONS.partners,
  PERMISSIONS.jobOffers,
  PERMISSIONS.touristStatistics,
  PERMISSIONS.events,
  PERMISSIONS.categories,
].flatMap(({ view, manage }) => [view, manage]);

/**
 * What the plugin adds to core, sent on every start. Every permission,
 * event and kind it names starts with `mto.`; job names are its own.
 * A new scope waits for the owner's approval.
 */
export const manifest = {
  title: 'MTO',
  description: 'Membership registrations and tourism content',
  version: config.version,
  ui: { remote: 'mto_ui', entry: config.uiEntryUrl },
  // `server.ts` serves the REST routes at /api/v1 and their document here.
  api: {
    url: `${config.publicUrl}/api`,
    docs: [
      { audience: 'member', path: '/openapi/member.json' },
      { audience: 'portal', path: '/openapi/portal.json' },
    ],
  },
  scopes: [
    'customers:read',
    'customers:write',
    'files:read',
    'files:write',
    'users:read',
    'payments:read',
    'payments:write',
    'portals:write',
    'secrets:write',
  ],
  permissions: [
    { action: PERMISSIONS.companies.view, label: 'View companies', group: 'MTO' },
    { action: PERMISSIONS.companies.manage, label: 'Add and change companies', group: 'MTO' },
    { action: PERMISSIONS.customers.view, label: 'View customers', group: 'MTO' },
    { action: PERMISSIONS.customers.manage, label: 'Add and change customers', group: 'MTO' },
    { action: PERMISSIONS.registrations.view, label: 'View membership applications', group: 'MTO' },
    {
      action: PERMISSIONS.registrations.manage,
      label: 'Review membership applications',
      group: 'MTO',
    },
    { action: PERMISSIONS.settings.view, label: 'View MTO settings', group: 'MTO' },
    { action: PERMISSIONS.settings.manage, label: 'Change MTO settings', group: 'MTO' },
    { action: PERMISSIONS.branches.view, label: 'View branches', group: 'MTO' },
    { action: PERMISSIONS.branches.manage, label: 'Create and change branches', group: 'MTO' },
    { action: PERMISSIONS.partners.view, label: 'View partners', group: 'MTO' },
    { action: PERMISSIONS.partners.manage, label: 'Create and change partners', group: 'MTO' },
    { action: PERMISSIONS.jobOffers.view, label: 'View job offers', group: 'MTO' },
    { action: PERMISSIONS.jobOffers.manage, label: 'Create and change job offers', group: 'MTO' },
    {
      action: PERMISSIONS.jobOffers.branchManage,
      label: 'Manage assigned branch job offers',
      group: 'MTO',
    },
    { action: PERMISSIONS.touristStatistics.view, label: 'View tourist statistics', group: 'MTO' },
    {
      action: PERMISSIONS.touristStatistics.manage,
      label: 'Manage tourist statistics',
      group: 'MTO',
    },
    { action: PERMISSIONS.events.view, label: 'View events', group: 'MTO' },
    { action: PERMISSIONS.events.manage, label: 'Create and change events', group: 'MTO' },
    { action: PERMISSIONS.events.review, label: 'Review events', group: 'MTO' },
    {
      action: PERMISSIONS.events.branchManage,
      label: 'Manage assigned branch events',
      group: 'MTO',
    },
    { action: PERMISSIONS.categories.view, label: 'View event categories', group: 'MTO' },
    { action: PERMISSIONS.categories.manage, label: 'Manage event categories', group: 'MTO' },
    {
      action: PERMISSIONS.branchStatistics.view,
      label: 'View assigned branch statistics',
      group: 'MTO',
    },
    {
      action: PERMISSIONS.branches.manageOwn,
      label: 'Change assigned branch details',
      group: 'MTO',
    },
  ],
  // Ready-made sets owners add to roles; core gives Members this one when the plugin is installed.
  permissionSets: [
    {
      key: 'admin',
      label: 'MTO Admin',
      description: 'Manage every MTO area, including settings',
      permissions: [
        ...registrationActions,
        ...contentActions,
        ...Object.values(PERMISSIONS.settings),
        PERMISSIONS.events.review,
        PERMISSIONS.branchStatistics.view,
      ],
    },
    {
      key: 'registration',
      label: 'MTO Registration Officer',
      description: 'Manage membership applications and their approval steps',
      permissions: registrationActions,
    },
    {
      key: 'content',
      label: 'MTO Content Editor',
      description: 'Manage branches, events, categories, partners, jobs and tourist statistics',
      permissions: [...contentActions, PERMISSIONS.events.review],
    },
    {
      key: 'branch_manager',
      label: 'MTO Branch Association Manager',
      description:
        'See assigned branches’ statistics, change their details and manage their private events and job offers',
      permissions: [
        PERMISSIONS.events.branchManage,
        PERMISSIONS.jobOffers.branchManage,
        PERMISSIONS.branchStatistics.view,
        PERMISSIONS.branches.manageOwn,
      ],
    },
    {
      key: 'member',
      label: 'MTO member',
      description: 'Views and manages registrations and branch associations',
      permissions: [PERMISSIONS.companies, PERMISSIONS.customers, PERMISSIONS.branches].flatMap(
        ({ view, manage }) => [view, manage],
      ),
      defaultRoles: ['member'],
    },
  ],
  ...activityManifest,
  subscriptions: ['core.company.*', 'core.customer.*', 'core.payment.paid'],
  jobs: manifestJobs,
} satisfies PluginManifest;
