import {
  IconBriefcase,
  IconBuilding,
  IconCalendar,
  IconCash,
  IconCheck,
  IconCircleCheck,
  IconEdit,
  IconMapPin,
  IconSitemap,
  IconTag,
  IconTrash,
} from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Badge,
  Command,
  DropdownMenu,
  PopoverScoped,
  RecordTable,
  RecordTableInlineCell,
  type RecordTableColumnDef,
  toast,
  useConfirm,
  useFormat,
  useOpenRecord,
} from 'erxes-ui';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RecordLinkCell } from '~/components/RecordLinkCell.tsx';
import { ContentRowMenu } from '~/components/ContentRowMenu.tsx';
import { orpc } from '~/orpc.ts';
import { useJobOfferPostedBy } from './JobOfferPostedBy.tsx';
import {
  canEditJobOffer,
  isJobClosed,
  type JobOffer,
  JOB_OFFER_TYPE,
  JOB_STATUSES,
  useJobOfferAccess,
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
  const access = useJobOfferAccess();
  const { confirm } = useConfirm();
  const queryClient = useQueryClient();

  const remove = useMutation(
    orpc.jobOffers.remove.mutationOptions({
      onSuccess: () => {
        toast({ variant: 'success', title: t('deleted', 'Deleted') });

        return queryClient.invalidateQueries({ queryKey: orpc.jobOffers.key() });
      },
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

  if (!canEditJobOffer(access.data, offer)) return null;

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

const StatusCell = ({ offer }: { offer: JobOffer }) => {
  const { t } = useTranslation('mto');
  const access = useJobOfferAccess();
  const labels = useJobOfferLabels();
  const queryClient = useQueryClient();
  const badgeId = useId();
  const [open, setOpen] = useState(false);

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
      id={badgeId}
      variant={closed ? 'destructive' : offer.status === 'published' ? 'success' : 'secondary'}
    >
      {closed ? labels.closed : labels.status[offer.status]}
    </Badge>
  );

  if (!canEditJobOffer(access.data, offer))
    return <RecordTableInlineCell>{badge}</RecordTableInlineCell>;

  const select = (status: JobOffer['status']) => {
    setOpen(false);

    if (status !== offer.status) update.mutate({ id: offer.id, status });
  };

  return (
    <PopoverScoped scope={`mto.job-offer.status.${offer.id}`} open={open} onOpenChange={setOpen}>
      <RecordTableInlineCell.Trigger
        aria-label={t('job-status', 'Status')}
        aria-labelledby={undefined}
        aria-describedby={badgeId}
        disabled={update.isPending}
      >
        {badge}
      </RecordTableInlineCell.Trigger>
      <RecordTableInlineCell.Content>
        <Command shouldFilter={false}>
          <Command.List>
            {JOB_STATUSES.map((status) => (
              <Command.Item
                key={status}
                value={status}
                disabled={status === offer.status}
                onSelect={() => select(status)}
              >
                <span>{labels.status[status]}</span>
                {status === offer.status && (
                  <IconCheck className="ml-auto size-4" aria-hidden="true" />
                )}
              </Command.Item>
            ))}
          </Command.List>
        </Command>
      </RecordTableInlineCell.Content>
    </PopoverScoped>
  );
};

const PostedByHead = () => {
  const { t } = useTranslation('mto');

  return <RecordTable.InlineHead label={t('job-posted-by', 'Posted by')} icon={IconSitemap} />;
};

const PostedByCell = ({ offer }: { offer: JobOffer }) => (
  <TextCell value={useJobOfferPostedBy()(offer)} />
);

const postedByColumn: RecordTableColumnDef<JobOffer> = {
  id: 'postedBy',
  size: 200,
  header: () => <PostedByHead />,
  cell: ({ row }) => <PostedByCell offer={row.original} />,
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
      cell: ({ row }) => <StatusCell offer={row.original} />,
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
    postedByColumn,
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
