import { createCoreClient } from '@erxes/plugin-sdk';
import { config, PLUGIN } from '#/config.ts';

/**
 * Core, called as this plugin: `core.forOrg(orgId).customers.get({ id })`.
 * Tokens last 15 minutes and carry the scopes the organisation granted.
 * Call core from the API only, outside request transactions.
 */
export const core = createCoreClient({
  coreUrl: config.coreUrl,
  plugin: PLUGIN,
  clientSecret: config.pluginSecret,
});

/** The actions members can be granted in core's roles. */
export const PERMISSIONS = {
  companies: { view: 'mto.company.view', manage: 'mto.company.manage' },
  customers: { view: 'mto.customer.view', manage: 'mto.customer.manage' },
  registrations: { view: 'mto.registration.view', manage: 'mto.registration.manage' },
  settings: { view: 'mto.settings.view', manage: 'mto.settings.manage' },
  branches: {
    view: 'mto.branch.view',
    manage: 'mto.branch.manage',
    manageOwn: 'mto.branch.manage_own',
  },
  partners: { view: 'mto.partner.view', manage: 'mto.partner.manage' },
  jobOffers: {
    view: 'mto.job_offer.view',
    manage: 'mto.job_offer.manage',
    branchManage: 'mto.job_offer.branch_manage',
  },
  touristStatistics: {
    view: 'mto.tourist_statistics.view',
    manage: 'mto.tourist_statistics.manage',
  },
  events: {
    view: 'mto.event.view',
    manage: 'mto.event.manage',
    review: 'mto.event.review',
    branchManage: 'mto.event.branch_manage',
  },
  categories: { view: 'mto.category.view', manage: 'mto.category.manage' },
  branchStatistics: { view: 'mto.branch_statistics.view' },
} as const;
