import {
  IconBuilding,
  IconChartPie,
  IconClipboardList,
  IconSitemap,
  IconUsers,
} from '@tabler/icons-react';
import type { IUIConfig } from 'erxes-ui';
import { lazy } from 'react';
import { getI18n } from 'react-i18next';
import { BRANCH_TYPE } from '@/branches/useBranches.ts';
import { categoryRecord } from '@/categories/record.tsx';
import { CONTACT_RECORD_TYPES } from '@/contacts/useContacts.ts';
import { eventRecord } from '@/events/record.tsx';
import jobOffersMn from '@/jobOffers/mn.json';
import { jobOfferRecords } from '@/jobOffers/records.tsx';
import partnersMn from '@/partners/mn.json';
import { partnerRecords } from '@/partners/records.tsx';
import { registrationReviewRecord } from '@/registrationReview/record.tsx';
import {
  touristArrivalPanelConfig,
  touristCountryPanelConfig,
} from '@/touristStatistics/panelConfig.ts';
import mn from '~/locales/mn.json';
import { PLUGIN } from '~/orpc.ts';

getI18n().addResourceBundle('mn', PLUGIN, { ...partnersMn, ...jobOffersMn, ...mn }, true, true);

// Core names the app tab by looking up the capitalised name ("Mto") in our words: an acronym.
getI18n().addResourceBundle('en', PLUGIN, { Mto: 'MTO' }, true, false);

// Loaded when a record first opens: web loads `./config` for every page.
const contactPanel = () => import('@/contacts/ContactPanel.tsx');
const ContactTitle = lazy(async () => ({ default: (await contactPanel()).ContactTitle }));
const ContactDetail = lazy(async () => ({ default: (await contactPanel()).ContactDetail }));
const CompanyNew = lazy(async () => ({ default: (await contactPanel()).CompanyNew }));
const CustomerNew = lazy(async () => ({ default: (await contactPanel()).CustomerNew }));

const ContactFormsTab = lazy(async () => ({
  default: (await import('@/contacts/ContactFormsTab.tsx')).ContactFormsTab,
}));

const branchPanel = () => import('@/branches/BranchPanel.tsx');
const BranchTitle = lazy(async () => ({ default: (await branchPanel()).BranchTitle }));
const BranchDetail = lazy(async () => ({ default: (await branchPanel()).BranchDetail }));
const BranchNew = lazy(async () => ({ default: (await branchPanel()).BranchNew }));

const BranchMembershipTab = lazy(async () => ({
  default: (await import('@/membershipStatistics/branchPanel.tsx')).BranchMembershipTab,
}));

const detailPath = (list: string) => (id: string) => `/${PLUGIN}/${list}/${encodeURIComponent(id)}`;

/**
 * What web reads from `./config`: the app tab, the page module under `/mto/*`, and the
 * records core's side panel opens. Core draws a record's panel; these slots fill it. A record
 * expands to `/mto/<list>/<id>` (`Mto.tsx`).
 */
export const CONFIG: IUIConfig = {
  name: PLUGIN,
  path: PLUGIN,
  icon: IconSitemap,
  modules: [{ name: PLUGIN, path: PLUGIN, icon: IconSitemap }],
  recordTypes: [
    {
      contentType: CONTACT_RECORD_TYPES.company,
      title: 'Company',
      icon: IconBuilding,
      activity: 'mto.company',
      detailPath: detailPath('companies'),
      Title: ContactTitle,
      Detail: ContactDetail,
      New: CompanyNew,
      tabs: [
        {
          value: 'forms',
          label: 'Forms',
          icon: IconClipboardList,
          component: ContactFormsTab,
        },
      ],
    },
    {
      contentType: CONTACT_RECORD_TYPES.customer,
      title: 'Customer',
      icon: IconUsers,
      activity: 'mto.customer',
      detailPath: detailPath('customers'),
      Title: ContactTitle,
      Detail: ContactDetail,
      New: CustomerNew,
      tabs: [
        {
          value: 'forms',
          label: 'Forms',
          icon: IconClipboardList,
          component: ContactFormsTab,
        },
      ],
    },
    {
      contentType: BRANCH_TYPE,
      title: 'Branch',
      icon: IconSitemap,
      activity: 'mto.branch',
      detailPath: detailPath('branches'),
      Title: BranchTitle,
      Detail: BranchDetail,
      New: BranchNew,
      tabs: [
        {
          value: 'membership',
          label: 'Membership',
          icon: IconChartPie,
          component: BranchMembershipTab,
        },
      ],
    },
    categoryRecord,
    eventRecord,
    registrationReviewRecord,
    jobOfferRecords,
    partnerRecords,
    touristArrivalPanelConfig,
    touristCountryPanelConfig,
  ],
};
