import { lazy } from 'react';
import { BRANCH_TYPE } from '@/branches/useBranches.ts';
import { CATEGORY_TYPE } from '@/categories/record.tsx';
import { EVENT_TYPE } from '@/events/record.tsx';
import { JOB_OFFER_TYPE } from '@/jobOffers/useJobOffers.ts';
import { PARTNER_TYPE } from '@/partners/usePartners.ts';
import {
  touristArrivalPanelConfig,
  touristCountryPanelConfig,
} from '@/touristStatistics/panelConfig.ts';

const BranchesPage = lazy(async () => ({
  default: (await import('@/branches/BranchesPage.tsx')).BranchesPage,
}));

const MembersPage = lazy(async () => ({
  default: (await import('@/members/index.tsx')).MembersPage,
}));

const PartnersPage = lazy(async () => ({
  default: (await import('@/partners/index.tsx')).PartnersPage,
}));

const JobOffersPage = lazy(async () => ({
  default: (await import('@/jobOffers/index.tsx')).JobOffersPage,
}));

const eventPages = () => import('@/events/EventsPage.tsx');

const EventsPage = lazy(async () => ({
  default: (await eventPages()).EventsPage,
}));

const PrivateEventsPage = lazy(async () => ({
  default: (await eventPages()).PrivateEventsPage,
}));

const CategoriesPage = lazy(async () => ({
  default: (await import('@/categories/CategoriesPage.tsx')).CategoriesPage,
}));

const MyBranchPage = lazy(async () => ({
  default: (await import('@/membershipStatistics/myBranch.tsx')).MyBranchPage,
}));

const MembershipStatisticsPage = lazy(async () => ({
  default: (await import('@/membershipStatistics/membershipSummary.tsx')).MembershipStatisticsPage,
}));

const statisticsPages = () => import('@/touristStatistics/pages.tsx');

const TouristStatisticsPage = lazy(async () => ({
  default: (await statisticsPages()).TouristStatisticsPage,
}));

const TouristCountsPage = lazy(async () => ({
  default: (await statisticsPages()).TouristCountsPage,
}));

const TouristCountriesPage = lazy(async () => ({
  default: (await statisticsPages()).TouristCountriesPage,
}));

export const contentRoutes = [
  {
    path: 'my-branch',
    Page: MyBranchPage,
    contentType: null,
    permission: 'branch_statistics.view',
  },
  {
    path: 'branches',
    Page: BranchesPage,
    contentType: BRANCH_TYPE,
    permission: ['branch.view', 'branch_statistics.view'],
  },
  { path: 'members', Page: MembersPage, contentType: null, permission: 'company.view' },
  { path: 'partners', Page: PartnersPage, contentType: PARTNER_TYPE, permission: 'partner.view' },
  {
    path: 'job-offers',
    Page: JobOffersPage,
    contentType: JOB_OFFER_TYPE,
    permission: ['job_offer.view', 'job_offer.branch_manage'],
  },
  {
    path: 'membership-statistics',
    Page: MembershipStatisticsPage,
    contentType: null,
    permission: 'registration.view',
  },
  {
    path: 'tourist-statistics',
    Page: TouristStatisticsPage,
    contentType: null,
    permission: 'tourist_statistics.view',
  },
  {
    path: 'tourist-statistics/counts',
    Page: TouristCountsPage,
    contentType: touristArrivalPanelConfig.contentType,
    permission: 'tourist_statistics.view',
  },
  {
    path: 'tourist-statistics/countries',
    Page: TouristCountriesPage,
    contentType: touristCountryPanelConfig.contentType,
    permission: 'tourist_statistics.view',
  },
  {
    path: 'events',
    Page: EventsPage,
    contentType: EVENT_TYPE,
    permission: ['event.view', 'event.branch_manage'],
  },
  {
    path: 'private-events',
    Page: PrivateEventsPage,
    contentType: null,
    permission: ['event.view', 'event.branch_manage'],
  },
  {
    path: 'categories',
    Page: CategoriesPage,
    contentType: CATEGORY_TYPE,
    permission: 'category.view',
  },
];
