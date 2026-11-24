import {
  IconCategory,
  IconEdit,
  IconHeartHandshake,
  IconTag,
  IconTrash,
} from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Badge,
  DropdownMenu,
  ListFilter,
  oneOf,
  PageContainer,
  readImage,
  RecordTable,
  RecordTableInlineCell,
  Select,
  type RecordTableColumnDef,
  type TListFilterField,
  toast,
  useConfirm,
  useListFilterParams,
  useOpenRecord,
  ViewBar,
} from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { ContentPageHeader } from '~/components/ContentPageHeader.tsx';
import { RecordLinkCell } from '~/components/RecordLinkCell.tsx';
import { ContentRowMenu } from '~/components/ContentRowMenu.tsx';
import { ListTable } from '~/components/ListTable.tsx';
import { useMtoCan } from '~/hooks/useMtoCan.ts';
import { orpc } from '~/orpc.ts';
import { PartnerCommandBar } from './PartnerCommandBar.tsx';
import {
  type Partner,
  PARTNER_TYPE,
  PARTNER_TYPES,
  usePartners,
  usePartnerTypes,
} from './usePartners.ts';

const PartnerName = ({ partner }: { partner: Partner }) => {
  return (
    <RecordLinkCell contentType={PARTNER_TYPE} id={partner.id}>
      {partner.logo && (
        <img
          src={readImage(partner.logo)}
          alt=""
          className="size-6 shrink-0 rounded object-contain"
        />
      )}
      <span className="truncate">{partner.name}</span>
    </RecordLinkCell>
  );
};

const PartnerActions = ({ partner }: { partner: Partner }) => {
  const { t } = useTranslation('mto');
  const { open } = useOpenRecord();
  const canManage = useMtoCan()('partner.manage');
  const { confirm } = useConfirm();
  const queryClient = useQueryClient();

  const remove = useMutation(
    orpc.partners.remove.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.partners.key() }),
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
      message: t('delete-partner-confirm', 'Delete {{name}}?', { name: partner.name }),
    }).then(() => remove.mutate({ id: partner.id }));

  if (!canManage) return null;

  return (
    <ContentRowMenu label={t('partner-actions', 'Partner actions')}>
      <DropdownMenu.Item onClick={() => open({ contentType: PARTNER_TYPE, contentId: partner.id })}>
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

const PartnerTypeCell = ({ partner, canManage }: { partner: Partner; canManage: boolean }) => {
  const { t } = useTranslation('mto');
  const types = usePartnerTypes();
  const queryClient = useQueryClient();

  const update = useMutation(
    orpc.partners.update.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.partners.key() }),
      onError: (error) =>
        toast({
          title: t('partner-save-failed', 'Could not save the partner'),
          description: error.message,
          variant: 'destructive',
        }),
    }),
  );

  const badge = <Badge variant="secondary">{types[partner.type]}</Badge>;

  if (!canManage) return <RecordTableInlineCell>{badge}</RecordTableInlineCell>;

  return (
    <Select
      value={partner.type}
      disabled={update.isPending}
      onValueChange={(value) => {
        const type = oneOf(PARTNER_TYPES, value);

        if (type && type !== partner.type) update.mutate({ id: partner.id, type });
      }}
    >
      <Select.Trigger aria-label={t('partner-type', 'Type')} variant="flush">
        {badge}
      </Select.Trigger>
      <Select.Content>
        {PARTNER_TYPES.map((type) => (
          <Select.Item key={type} value={type}>
            {types[type]}
          </Select.Item>
        ))}
      </Select.Content>
    </Select>
  );
};

const useColumns = (canManage: boolean): RecordTableColumnDef<Partner>[] => {
  const { t } = useTranslation('mto');

  return [
    {
      id: 'more',
      size: 33,
      header: () => <RecordTable.ColumnSelector />,
      cell: ({ row }) => <PartnerActions partner={row.original} />,
    },
    ...(canManage ? [RecordTable.checkboxColumnOf<Partner>()] : []),
    {
      id: 'name',
      accessorKey: 'name',
      size: 320,
      header: () => <RecordTable.InlineHead label={t('name', 'Name')} icon={IconTag} />,
      cell: ({ row }) => <PartnerName partner={row.original} />,
    },
    {
      id: 'type',
      accessorKey: 'type',
      size: 220,
      header: () => (
        <RecordTable.InlineHead label={t('partner-type', 'Type')} icon={IconCategory} />
      ),
      cell: ({ row }) => <PartnerTypeCell partner={row.original} canManage={canManage} />,
    },
  ];
};

export const PartnersPage = () => {
  const { t } = useTranslation('mto');
  const { openNew } = useOpenRecord();
  const canManage = useMtoCan()('partner.manage');
  const types = usePartnerTypes();
  const filters = useListFilterParams();
  const list = usePartners(filters);
  const rows = list.data?.pages.flatMap((page) => page.items) ?? [];

  const fields: TListFilterField[] = [
    { path: 'subject.name', label: t('name', 'Name'), type: 'text', icon: IconTag },
    {
      path: 'subject.type',
      label: t('partner-type', 'Type'),
      type: 'select',
      icon: IconCategory,
      options: Object.entries(types).map(([value, label]) => ({ value, label })),
    },
  ];

  const columns = useColumns(canManage);

  return (
    <PageContainer>
      <ContentPageHeader
        items={[
          { label: t('partners', 'Partners'), to: '/mto/partners', icon: IconHeartHandshake },
        ]}
        add={
          canManage
            ? { label: t('add-partner', 'Add partner'), onClick: () => openNew(PARTNER_TYPE) }
            : undefined
        }
      />
      <ViewBar recordType={PARTNER_TYPE} allLabel={t('all-partners', 'All partners')}>
        <ListFilter
          id="mto-partners"
          recordType={PARTNER_TYPE}
          fields={fields}
          totalCount={list.data?.pages[0]?.totalCount}
        />
      </ViewBar>
      <ListTable
        id="partners"
        stickyColumns={['more', 'checkbox', 'name']}
        columns={columns}
        rows={rows}
        error={list.error}
        loading={list.isPending}
        hasNextPage={list.hasNextPage}
        onFetchMore={() => void list.fetchNextPage({ cancelRefetch: false })}
        empty={t('no-partners', 'No partners yet')}
      >
        {canManage && <PartnerCommandBar />}
      </ListTable>
    </PageContainer>
  );
};
