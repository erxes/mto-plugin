import {
  IconBriefcase,
  IconBuilding,
  IconCalendar,
  IconCash,
  IconCircleCheck,
  IconEdit,
  IconMapPin,
  IconTag,
  IconTrash,
} from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Badge,
  DropdownMenu,
  oneOf,
  RecordTable,
  RecordTableInlineCell,
  Select,
  type RecordTableColumnDef,
  toast,
  useConfirm,
  useFormat,
  useOpenRecord,
} from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { useMtoCan } from '~/hooks/useMtoCan.ts';
import { RecordLinkCell } from '~/components/RecordLinkCell.tsx';
import { ContentRowMenu } from '~/components/ContentRowMenu.tsx';
import { orpc } from '~/orpc.ts';
import {
  isJobClosed,
  type JobOffer,
  JOB_OFFER_TYPE,
  JOB_STATUSES,
  useJobOfferLabels,
} from './useJobOffers.ts';

const JobOfferName = ({ offer }: { offer: JobOffer }) => {
  return (
    <RecordLinkCell contentType={JOB_OFFER_TYPE} id={offer.id}>
      <span className="truncate">{offer.title}</span>
    </RecordLinkCell>
  );
};

const JobOfferActions = ({ offer }: { offer: JobOffer }) => {
  const { t } = useTranslation('mto');
  const { open } = useOpenRecord();
  const canManage = useMtoCan()('job_offer.manage');
  const { confirm } = useConfirm();
  const queryClient = useQueryClient();

  const remove = useMutation(
    orpc.jobOffers.remove.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.jobOffers.key() }),
      onError: (error) =>
        toast({
          title: t('delete-failed', 'Could not delete'),
          description: error.message,
          variant: 'destructive',
        }),
    }),
  );

  const ask = () =>
    void confirm({
      message: t('delete-job-confirm', 'Delete {{name}}?', { name: offer.title }),
    }).then(() => remove.mutate({ id: offer.id }));

  if (!canManage) return null;

  return (
    <ContentRowMenu label={t('job-actions', 'Job offer actions')}>
      <DropdownMenu.Item onClick={() => open({ contentType: JOB_OFFER_TYPE, contentId: offer.id })}>
        <IconEdit />
        {t('edit', 'Edit')}
      </DropdownMenu.Item>

      <DropdownMenu.Item variant="destructive" onClick={ask}>
        <IconTrash />
        {t('delete', 'Delete')}
      </DropdownMenu.Item>
    </ContentRowMenu>
  );
};

const TextCell = ({ value }: { value?: string }) => (
  <RecordTableInlineCell>
    <span className="truncate">{value}</span>
  </RecordTableInlineCell>
);

const Salary = ({ offer }: { offer: JobOffer }) => {
  const { t } = useTranslation('mto');
  const { number } = useFormat();
  const { salaryMin: min, salaryMax: max, salaryCurrency: currency } = offer;

  if (min !== null && max !== null && min !== max)
    return <TextCell value={`${number(min)}–${number(max)} ${currency}`} />;

  if (min !== null && min === max) return <TextCell value={`${number(min)} ${currency}`} />;

  if (min !== null)
    return (
      <TextCell
        value={t('job-salary-min-display', 'From {{amount}} {{currency}}', {
          amount: number(min),
          currency,
        })}
      />
    );

  if (max !== null)
    return (
      <TextCell
        value={t('job-salary-max-display', 'Up to {{amount}} {{currency}}', {
          amount: number(max),
          currency,
        })}
      />
    );

  return (
    <TextCell
      value={offer.salaryNegotiable ? t('job-salary-negotiable', 'Negotiable') : undefined}
    />
  );
};

const StatusCell = ({ offer, canManage }: { offer: JobOffer; canManage: boolean }) => {
  const { t } = useTranslation('mto');
  const labels = useJobOfferLabels();
  const queryClient = useQueryClient();

  const update = useMutation(
    orpc.jobOffers.update.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.jobOffers.key() }),
      onError: (error) =>
        toast({
          title: t('job-save-failed', 'Could not save the job offer'),
          description: error.message,
          variant: 'destructive',
        }),
    }),
  );

  const closed = isJobClosed(offer);

  const badge = (
    <Badge
      variant={closed ? 'destructive' : offer.status === 'published' ? 'success' : 'secondary'}
    >
      {closed ? labels.closed : labels.status[offer.status]}
    </Badge>
  );

  if (!canManage) return <RecordTableInlineCell>{badge}</RecordTableInlineCell>;

  return (
    <Select
      value={offer.status}
      disabled={update.isPending}
      onValueChange={(value) => {
        const status = oneOf(JOB_STATUSES, value);

        if (status && status !== offer.status) update.mutate({ id: offer.id, status });
      }}
    >
      <Select.Trigger aria-label={t('job-status', 'Status')} variant="flush">
        {badge}
      </Select.Trigger>
      <Select.Content>
        {JOB_STATUSES.map((status) => (
          <Select.Item key={status} value={status}>
            {labels.status[status]}
          </Select.Item>
        ))}
      </Select.Content>
    </Select>
  );
};

const moreColumn: RecordTableColumnDef<JobOffer> = {
  id: 'more',
  size: 33,
  header: () => <RecordTable.ColumnSelector />,
  cell: ({ row }) => <JobOfferActions offer={row.original} />,
};

export const useJobOfferColumns = (canManage: boolean): RecordTableColumnDef<JobOffer>[] => {
  const { t } = useTranslation('mto');
  const labels = useJobOfferLabels();
  const { date } = useFormat();

  return [
    moreColumn,
    ...(canManage ? [RecordTable.checkboxColumnOf<JobOffer>()] : []),
    {
      id: 'title',
      accessorKey: 'title',
      size: 280,
      header: () => <RecordTable.InlineHead label={t('job-title', 'Title')} icon={IconTag} />,
      cell: ({ row }) => <JobOfferName offer={row.original} />,
    },
    {
      id: 'status',
      accessorKey: 'status',
      size: 140,
      header: () => (
        <RecordTable.InlineHead label={t('job-status', 'Status')} icon={IconCircleCheck} />
      ),
      cell: ({ row }) => <StatusCell offer={row.original} canManage={canManage} />,
    },
    {
      id: 'companyName',
      accessorKey: 'companyName',
      size: 220,
      header: () => (
        <RecordTable.InlineHead label={t('job-company-name', 'Company name')} icon={IconBuilding} />
      ),
      cell: ({ row }) => <TextCell value={row.original.companyName} />,
    },
    {
      id: 'location',
      accessorKey: 'location',
      size: 160,
      header: () => (
        <RecordTable.InlineHead label={t('job-location', 'Location')} icon={IconMapPin} />
      ),
      cell: ({ row }) => <TextCell value={row.original.location} />,
    },
    {
      id: 'employmentType',
      accessorKey: 'employmentType',
      size: 160,
      header: () => (
        <RecordTable.InlineHead
          label={t('job-employment-type', 'Employment type')}
          icon={IconBriefcase}
        />
      ),
      cell: ({ row }) => <TextCell value={labels.employment[row.original.employmentType]} />,
    },
    {
      id: 'salary',
      size: 220,
      header: () => <RecordTable.InlineHead label={t('job-salary', 'Salary')} icon={IconCash} />,
      cell: ({ row }) => <Salary offer={row.original} />,
    },
    {
      id: 'deadline',
      accessorKey: 'deadline',
      size: 180,
      header: () => (
        <RecordTable.InlineHead
          label={t('job-deadline', 'Application deadline')}
          icon={IconCalendar}
        />
      ),
      cell: ({ row }) => (
        <TextCell value={row.original.deadline ? date(row.original.deadline) : undefined} />
      ),
    },
  ];
};
