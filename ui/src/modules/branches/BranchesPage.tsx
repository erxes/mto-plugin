import {
  IconCategory,
  IconMail,
  IconShieldCheck,
  IconSitemap,
  IconTrash,
  IconUser,
} from '@tabler/icons-react';
import {
  Badge,
  DropdownMenu,
  ListFilter,
  PageContainer,
  RecordTable,
  type RecordTableColumnDef,
  RecordTableInlineCell,
  type TListFilterField,
  useConfirm,
  useOpenRecord,
  ViewBar,
} from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { ContentPageHeader } from '~/components/ContentPageHeader.tsx';
import { ContentRowMenu } from '~/components/ContentRowMenu.tsx';
import { ListTable } from '~/components/ListTable.tsx';
import { RecordLinkCell } from '~/components/RecordLinkCell.tsx';
import { useMtoCan } from '~/hooks/useMtoCan.ts';
import {
  type Branch,
  BRANCH_CATEGORIES,
  BRANCH_RIGHTS,
  BRANCH_TYPE,
  useBranches,
  useBranchLabels,
  useRemoveBranch,
} from './useBranches.ts';

const CATEGORY_BADGES = {
  market: 'warning',
  professional: 'info',
  province: 'success',
} as const;

const PersonCell = ({ name, phone }: { name: string; phone: string }) => (
  <RecordTableInlineCell>
    <span className="truncate">{[name, phone].filter(Boolean).join(' · ')}</span>
  </RecordTableInlineCell>
);

const BranchActions = ({ branch }: { branch: Branch }) => {
  const { t } = useTranslation('mto');
  const { open } = useOpenRecord();
  const { confirm } = useConfirm();
  const remove = useRemoveBranch();

  const ask = () =>
    void confirm({
      message: t('delete-branch-confirm', 'Delete {{name}}?', { name: branch.name }),
    }).then(() => remove.mutate({ id: branch.id }));

  return (
    <ContentRowMenu label={t('record-actions', 'Record actions')}>
      <DropdownMenu.Item onClick={() => open({ contentType: BRANCH_TYPE, contentId: branch.id })}>
        {t('edit', 'Edit')}
      </DropdownMenu.Item>
      <DropdownMenu.Item variant="destructive" disabled={remove.isPending} onClick={ask}>
        <IconTrash />
        {t('delete', 'Delete')}
      </DropdownMenu.Item>
    </ContentRowMenu>
  );
};

const useColumns = (canManage: boolean): RecordTableColumnDef<Branch>[] => {
  const { t } = useTranslation('mto');
  const labels = useBranchLabels();

  return [
    {
      id: 'more',
      size: 33,
      header: () => <RecordTable.ColumnSelector />,
      cell: ({ row }) => canManage && <BranchActions branch={row.original} />,
    },
    {
      id: 'name',
      size: 300,
      header: () => <RecordTable.InlineHead icon={IconSitemap} label={t('name', 'Name')} />,
      cell: ({ row: { original } }) => (
        <RecordLinkCell contentType={BRANCH_TYPE} id={original.id}>
          <span className="truncate">{original.name}</span>
        </RecordLinkCell>
      ),
    },
    {
      id: 'category',
      size: 180,
      header: () => (
        <RecordTable.InlineHead icon={IconCategory} label={t('category', 'Category')} />
      ),
      cell: ({ row: { original } }) => (
        <RecordTableInlineCell>
          <Badge variant={CATEGORY_BADGES[original.category]}>
            {labels.category[original.category]}
          </Badge>
        </RecordTableInlineCell>
      ),
    },
    {
      id: 'rights',
      size: 180,
      header: () => <RecordTable.InlineHead icon={IconShieldCheck} label={t('rights', 'Rights')} />,
      cell: ({ row: { original } }) => (
        <RecordTableInlineCell>
          <Badge variant={original.rights === 'full' ? 'secondary' : 'muted'}>
            {labels.rights[original.rights]}
          </Badge>
        </RecordTableInlineCell>
      ),
    },
    {
      id: 'leader',
      size: 240,
      header: () => <RecordTable.InlineHead icon={IconUser} label={t('leader', 'Leader')} />,
      cell: ({ row }) => (
        <PersonCell name={row.original.leaderName} phone={row.original.leaderPhone} />
      ),
    },
    {
      id: 'contact',
      size: 240,
      header: () => (
        <RecordTable.InlineHead icon={IconUser} label={t('contact-person', 'Contact person')} />
      ),
      cell: ({ row }) => (
        <PersonCell name={row.original.contactName} phone={row.original.contactPhone} />
      ),
    },
    {
      id: 'email',
      size: 240,
      header: () => <RecordTable.InlineHead icon={IconMail} label={t('email', 'Email')} />,
      cell: ({ row }) => (
        <RecordTableInlineCell>
          <span className="truncate">{row.original.email}</span>
        </RecordTableInlineCell>
      ),
    },
  ];
};

const useBranchFields = (): TListFilterField[] => {
  const { t } = useTranslation('mto');
  const labels = useBranchLabels();

  return [
    { path: 'subject.name', label: t('name', 'Name'), type: 'text', icon: IconSitemap },
    {
      path: 'subject.category',
      label: t('category', 'Category'),
      type: 'select',
      icon: IconCategory,
      options: BRANCH_CATEGORIES.map((value) => ({ value, label: labels.category[value] })),
    },
    {
      path: 'subject.rights',
      label: t('rights', 'Rights'),
      type: 'select',
      icon: IconShieldCheck,
      options: BRANCH_RIGHTS.map((value) => ({ value, label: labels.rights[value] })),
    },
  ];
};

export const BranchesPage = () => {
  const { t } = useTranslation('mto');
  const { openNew } = useOpenRecord();
  const canManage = useMtoCan()('branch.manage');
  const columns = useColumns(canManage);
  const fields = useBranchFields();
  const { data, isPending, error, hasNextPage, fetchNextPage } = useBranches();
  const rows = data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <PageContainer>
      <ContentPageHeader
        items={[
          { label: t('branches', 'Branch associations'), to: '/mto/branches', icon: IconSitemap },
        ]}
        add={
          canManage
            ? { label: t('add-branch', 'Add branch'), onClick: () => openNew(BRANCH_TYPE) }
            : undefined
        }
      />
      <ViewBar recordType={BRANCH_TYPE} allLabel={t('all-branches', 'All branches')}>
        <ListFilter
          id="mto-branches"
          recordType={BRANCH_TYPE}
          fields={fields}
          totalCount={data?.pages[0]?.totalCount}
        />
      </ViewBar>
      <ListTable
        id="branches"
        columns={columns}
        rows={rows}
        loading={isPending}
        error={error}
        hasNextPage={hasNextPage}
        onFetchMore={() => void fetchNextPage({ cancelRefetch: false })}
        empty={t('no-branches', 'No branches yet')}
        stickyColumns={['more', 'name']}
      />
    </PageContainer>
  );
};
