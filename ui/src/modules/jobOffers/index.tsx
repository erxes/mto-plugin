import {
  IconBriefcase,
  IconBuilding,
  IconCalendar,
  IconCircleCheck,
  IconMapPin,
  IconTag,
} from '@tabler/icons-react';
import {
  ListFilter,
  PageContainer,
  type TListFilterField,
  useListFilterParams,
  useOpenRecord,
  ViewBar,
} from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { ContentPageHeader } from '~/components/ContentPageHeader.tsx';
import { ListTable } from '~/components/ListTable.tsx';
import { useMtoCan } from '~/hooks/useMtoCan.ts';
import { useJobOfferColumns } from './JobOfferColumns.tsx';
import { JobOfferCommandBar } from './JobOfferCommandBar.tsx';
import { JOB_OFFER_TYPE, useJobOfferLabels, useJobOffers } from './useJobOffers.ts';

const useFields = (): TListFilterField[] => {
  const { t } = useTranslation('mto');
  const labels = useJobOfferLabels();

  return [
    { path: 'subject.title', label: t('job-title', 'Title'), type: 'text', icon: IconTag },
    {
      path: 'subject.status',
      label: t('job-status', 'Status'),
      type: 'select',
      icon: IconCircleCheck,
      options: Object.entries(labels.status).map(([value, label]) => ({ value, label })),
    },
    {
      path: 'subject.companyName',
      label: t('job-company-name', 'Company name'),
      type: 'text',
      icon: IconBuilding,
    },
    {
      path: 'subject.location',
      label: t('job-location', 'Location'),
      type: 'text',
      icon: IconMapPin,
    },
    {
      path: 'subject.employmentType',
      label: t('job-employment-type', 'Employment type'),
      type: 'select',
      icon: IconBriefcase,
      options: Object.entries(labels.employment).map(([value, label]) => ({ value, label })),
    },
    {
      path: 'subject.deadline',
      label: t('job-deadline', 'Application deadline'),
      type: 'date',
      icon: IconCalendar,
    },
  ];
};

export const JobOffersPage = () => {
  const { t } = useTranslation('mto');
  const { openNew } = useOpenRecord();
  const canManage = useMtoCan()('job_offer.manage');
  const fields = useFields();
  const filters = useListFilterParams();
  const list = useJobOffers(filters);
  const columns = useJobOfferColumns(canManage);
  const rows = list.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <PageContainer>
      <ContentPageHeader
        items={[
          { label: t('job-offers', 'Job offers'), to: '/mto/job-offers', icon: IconBriefcase },
        ]}
        add={
          canManage
            ? { label: t('add-job-offer', 'Add job offer'), onClick: () => openNew(JOB_OFFER_TYPE) }
            : undefined
        }
      />
      <ViewBar recordType={JOB_OFFER_TYPE} allLabel={t('all-job-offers', 'All job offers')}>
        <ListFilter
          id="mto-job-offers"
          recordType={JOB_OFFER_TYPE}
          fields={fields}
          totalCount={list.data?.pages[0]?.totalCount}
        />
      </ViewBar>
      <ListTable
        id="job-offers"
        stickyColumns={['more', 'checkbox', 'title']}
        columns={columns}
        rows={rows}
        error={list.error}
        loading={list.isPending}
        hasNextPage={list.hasNextPage}
        onFetchMore={() => void list.fetchNextPage({ cancelRefetch: false })}
        empty={t('no-job-offers', 'No job offers yet')}
      >
        {canManage && <JobOfferCommandBar />}
      </ListTable>
    </PageContainer>
  );
};
