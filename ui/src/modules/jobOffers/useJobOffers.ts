import type { InferClientOutputs } from '@orpc/client';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import type { Client } from '@mto/api';
import type { useListFilterParams } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { orpc, PLUGIN } from '~/orpc.ts';

export type JobOffer = InferClientOutputs<Client>['jobOffers']['get'];

export type JobOfferAccess = InferClientOutputs<Client>['jobOffers']['access'];

export const JOB_OFFER_TYPE = `${PLUGIN}:job_offer`;
export const NO_BRANCH = '_none';
export const JOB_STATUSES: JobOffer['status'][] = ['draft', 'published'];

export const isJobClosed = (offer: JobOffer, now = new Date()) =>
  offer.status === 'published' &&
  offer.deadline !== null &&
  new Date(`${offer.deadline}T23:59:59.999+08:00`) < now;

export const JOB_EMPLOYMENT_TYPES: JobOffer['employmentType'][] = [
  'full_time',
  'part_time',
  'contract',
  'internship',
  'temporary',
];

export const useJobOfferLabels = () => {
  const { t } = useTranslation('mto');

  return {
    closed: t('job-status-closed', 'Closed'),
    status: {
      draft: t('job-status-draft', 'Draft'),
      published: t('job-status-published', 'Published'),
    } satisfies Record<JobOffer['status'], string>,
    employment: {
      full_time: t('job-employment-full-time', 'Full-time'),
      part_time: t('job-employment-part-time', 'Part-time'),
      contract: t('job-employment-contract', 'Contract'),
      internship: t('job-employment-internship', 'Internship'),
      temporary: t('job-employment-temporary', 'Temporary'),
    } satisfies Record<JobOffer['employmentType'], string>,
  };
};

export const useJobOffers = (filters: ReturnType<typeof useListFilterParams>) =>
  useInfiniteQuery(
    orpc.jobOffers.list.infiniteOptions({
      input: (cursor: string | undefined) => ({ cursor, ...filters }),
      initialPageParam: undefined,
      getNextPageParam: (page) => page.nextCursor ?? undefined,
    }),
  );

export const useJobOffer = (id: string) =>
  useQuery(orpc.jobOffers.get.queryOptions({ input: { id } }));

export const useJobOfferAccess = () => useQuery(orpc.jobOffers.access.queryOptions({ input: {} }));

export const canEditJobOffer = (access: JobOfferAccess | undefined, offer: JobOffer) =>
  Boolean(
    access?.canManage &&
    (access.canManageAll ||
      (!offer.companyId && access.branches.some(({ id }) => id === offer.branchId))),
  );

export const useJobOfferApplications = (id: string) =>
  useQuery(orpc.jobOffers.applications.queryOptions({ input: { id } }));
