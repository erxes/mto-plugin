import {
  IconCalendar,
  IconCategory,
  IconCheck,
  IconCircleCheck,
  IconPlayerPause,
  IconPlugConnected,
  IconProgressCheck,
  IconTag,
  IconUsersGroup,
  IconWorld,
} from '@tabler/icons-react';
import {
  Badge,
  Command,
  DropdownMenu,
  PageContainer,
  PopoverScoped,
  RecordTable,
  RecordTableInlineCell,
  type RecordTableColumnDef,
  type TListFilterField,
  useListFilterParams,
} from 'erxes-ui';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CONTACT_RECORD_TYPES, useRegistrationTypeLabels } from '@/contacts/useContacts.ts';
import { RegistrationDateCell } from '@/registrationReview/RegistrationDateCells.tsx';
import { ContentPageHeader } from '~/components/ContentPageHeader.tsx';
import { ContentRowMenu } from '~/components/ContentRowMenu.tsx';
import { ListFilterBar } from '~/components/ListFilterBar.tsx';
import { ListTable } from '~/components/ListTable.tsx';
import { RecordLinkCell } from '~/components/RecordLinkCell.tsx';
import { useMtoCan } from '~/hooks/useMtoCan.ts';
import {
  type Member,
  MEMBER_STATUSES,
  type MemberStatus,
  SETTABLE_MEMBER_STATUSES,
  type SettableMemberStatus,
  useMembers,
  useMemberStatusLabels,
  useSetMemberStatus,
} from './useMembers.ts';

const STATUS_VARIANTS = {
  pending: 'warning',
  approved: 'success',
  suspended: 'secondary',
} as const satisfies Record<MemberStatus, string>;

const MemberActions = ({ member }: { member: Member }) => {
  const { t } = useTranslation('mto');
  const canManage = useMtoCan()('company.manage');
  const setStatus = useSetMemberStatus();

  if (!canManage) return null;

  const approve = member.memberStatus !== 'approved';

  return (
    <ContentRowMenu label={t('member.actions', 'Member actions')}>
      <DropdownMenu.Item
        disabled={setStatus.isPending}
        onClick={() =>
          setStatus.mutate({ id: member.id, status: approve ? 'approved' : 'suspended' })
        }
      >
        {approve ? <IconCircleCheck /> : <IconPlayerPause />}
        {approve ? t('member.approve', 'Approve') : t('member.suspend', 'Suspend')}
      </DropdownMenu.Item>
    </ContentRowMenu>
  );
};

const MemberStatusBadge = ({ status }: { status: MemberStatus }) => {
  const statuses = useMemberStatusLabels();

  return <Badge variant={STATUS_VARIANTS[status]}>{statuses[status]}</Badge>;
};

const EditableMemberStatus = ({ member }: { member: Member }) => {
  const { t } = useTranslation('mto');
  const valueId = useId();
  const [open, setOpen] = useState(false);
  const statuses = useMemberStatusLabels();
  const setStatus = useSetMemberStatus();
  const current = member.memberStatus;

  const select = (status: SettableMemberStatus) => {
    setOpen(false);
    setStatus.mutate({ id: member.id, status });
  };

  return (
    <PopoverScoped scope={`mto.member.status.${member.id}`} open={open} onOpenChange={setOpen}>
      <RecordTableInlineCell.Trigger
        aria-label={t('member.change-status', 'Change member status')}
        aria-labelledby={undefined}
        aria-describedby={valueId}
        disabled={setStatus.isPending}
      >
        <span id={valueId} className="flex min-w-0 items-center gap-2">
          <MemberStatusBadge status={current} />
        </span>
      </RecordTableInlineCell.Trigger>
      <RecordTableInlineCell.Content>
        <Command shouldFilter={false}>
          <Command.List>
            {SETTABLE_MEMBER_STATUSES.map((status) => (
              <Command.Item
                key={status}
                value={status}
                disabled={status === current}
                onSelect={() => select(status)}
              >
                <span>{statuses[status]}</span>
                {status === current && <IconCheck className="ml-auto size-4" aria-hidden="true" />}
              </Command.Item>
            ))}
          </Command.List>
        </Command>
      </RecordTableInlineCell.Content>
    </PopoverScoped>
  );
};

const MemberStatusCell = ({ member }: { member: Member }) => {
  const canManage = useMtoCan()('company.manage');

  if (canManage) return <EditableMemberStatus member={member} />;

  return (
    <RecordTableInlineCell>
      <MemberStatusBadge status={member.memberStatus} />
    </RecordTableInlineCell>
  );
};

const MemberTypeCell = ({ membershipTypeId }: { membershipTypeId: string }) => {
  const types = useRegistrationTypeLabels();

  return (
    <RecordTableInlineCell>
      <span className="truncate">
        {Object.entries(types).find(([id]) => id === membershipTypeId)?.[1] ?? membershipTypeId}
      </span>
    </RecordTableInlineCell>
  );
};

const WorkspaceCell = ({ url }: { url: string | null }) => (
  <RecordTableInlineCell>
    {url && (
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className="truncate text-primary hover:underline"
      >
        {url.replace(/^https:\/\//, '')}
      </a>
    )}
  </RecordTableInlineCell>
);

const head = (label: string, icon: typeof IconTag) => () => (
  <RecordTable.InlineHead label={label} icon={icon} />
);

const useColumns = (): RecordTableColumnDef<Member>[] => {
  const { t } = useTranslation('mto');

  return [
    {
      id: 'more',
      size: 33,
      header: () => <RecordTable.ColumnSelector />,
      cell: ({ row }) => <MemberActions member={row.original} />,
    },
    {
      id: 'name',
      accessorKey: 'name',
      size: 280,
      header: head(t('name', 'Name'), IconTag),
      cell: ({ row }) => (
        <RecordLinkCell contentType={CONTACT_RECORD_TYPES.company} id={row.original.id}>
          <span className="truncate">{row.original.name}</span>
        </RecordLinkCell>
      ),
    },
    {
      id: 'memberStatus',
      accessorKey: 'memberStatus',
      size: 170,
      header: head(t('status', 'Status'), IconProgressCheck),
      cell: ({ row }) => <MemberStatusCell member={row.original} />,
    },
    {
      id: 'membershipTypeId',
      accessorKey: 'membershipTypeId',
      size: 200,
      header: head(t('member.type', 'Membership type'), IconCategory),
      cell: ({ row }) => <MemberTypeCell membershipTypeId={row.original.membershipTypeId} />,
    },
    {
      id: 'source',
      accessorKey: 'source',
      size: 110,
      header: head(t('link.title', 'PMS / TMS'), IconPlugConnected),
      cell: ({ row }) => (
        <RecordTableInlineCell>{row.original.source?.toUpperCase() ?? ''}</RecordTableInlineCell>
      ),
    },
    {
      id: 'workspaceUrl',
      accessorKey: 'workspaceUrl',
      size: 260,
      header: head(t('member.workspace', 'Workspace'), IconWorld),
      cell: ({ row }) => <WorkspaceCell url={row.original.workspaceUrl} />,
    },
    {
      id: 'lastSentAt',
      accessorKey: 'lastSentAt',
      size: 160,
      header: head(t('link.last-sent', 'Last sent'), IconCalendar),
      cell: ({ row }) => <RegistrationDateCell value={row.original.lastSentAt} />,
    },
    {
      id: 'createdAt',
      accessorKey: 'createdAt',
      size: 160,
      header: head(t('added', 'Added'), IconCalendar),
      cell: ({ row }) => <RegistrationDateCell value={row.original.createdAt} />,
    },
  ];
};

/** Member companies on the network, like education's centers: staff approve the ones that sign up. */
export const MembersPage = () => {
  const { t } = useTranslation('mto');
  const statuses = useMemberStatusLabels();
  const types = useRegistrationTypeLabels();
  const filters = useListFilterParams();
  const list = useMembers(filters);
  const rows = list.data?.pages.flatMap((page) => page.items) ?? [];

  const fields: TListFilterField[] = [
    { path: 'subject.name', label: t('name', 'Name'), type: 'text', icon: IconTag },
    {
      path: 'subject.memberStatus',
      label: t('status', 'Status'),
      type: 'select',
      icon: IconProgressCheck,
      options: MEMBER_STATUSES.map((value) => ({ value, label: statuses[value] })),
    },
    {
      path: 'subject.membershipTypeId',
      label: t('member.type', 'Membership type'),
      type: 'select',
      icon: IconCategory,
      options: Object.entries(types).map(([value, label]) => ({ value, label })),
    },
    {
      path: 'subject.source',
      label: t('link.title', 'PMS / TMS'),
      type: 'select',
      icon: IconPlugConnected,
      options: [
        { value: 'pms', label: 'PMS' },
        { value: 'tms', label: 'TMS' },
      ],
    },
    { path: 'subject.createdAt', label: t('added', 'Added'), type: 'date', icon: IconCalendar },
  ];

  return (
    <PageContainer>
      <ContentPageHeader
        items={[{ label: t('members', 'Members'), to: '/mto/members', icon: IconUsersGroup }]}
      />
      <ListFilterBar
        id="mto-members"
        fields={fields}
        totalCount={list.data?.pages[0]?.totalCount}
      />
      <ListTable
        id="members"
        stickyColumns={['more', 'name']}
        columns={useColumns()}
        rows={rows}
        error={list.error}
        loading={list.isPending}
        hasNextPage={list.hasNextPage}
        onFetchMore={() => void list.fetchNextPage({ cancelRefetch: false })}
        empty={t('member.empty', 'No member companies yet')}
      />
    </PageContainer>
  );
};
