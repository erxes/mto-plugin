import { IconChartBar, IconEdit, IconSitemap, IconTrash, type Icon } from '@tabler/icons-react';
import {
  DropdownMenu,
  ListFilter,
  PageContainer,
  type RecordTableColumnDef,
  type TListFilterField,
  useOpenRecord,
  ViewBar,
} from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { AppBreadcrumb } from '~/components/AppBreadcrumb.tsx';
import { ContentPageHeader } from '~/components/ContentPageHeader.tsx';
import { ContentRowMenu } from '~/components/ContentRowMenu.tsx';
import { ListTable } from '~/components/ListTable.tsx';
import { RecordDeleteBar } from '~/components/RecordDeleteBar.tsx';
import { useMtoCan } from '~/hooks/useMtoCan.ts';
import type { ARRIVAL_TYPE, COUNTRY_TYPE } from './records.ts';
import { STATISTIC_PATH, useDeleteTouristRecords } from './records.ts';

type TouristRecordType = typeof ARRIVAL_TYPE | typeof COUNTRY_TYPE;

const useStatisticCrumb = () => {
  const { t } = useTranslation('mto', { keyPrefix: 'touristStatistic' });

  return {
    label: t('breadcrumb.statistics', 'Tourist statistics'),
    to: STATISTIC_PATH,
    icon: IconChartBar,
  };
};

export const TouristBreadcrumb = () => (
  <AppBreadcrumb items={[{ label: 'MTO', to: '/mto', icon: IconSitemap }, useStatisticCrumb()]} />
);

const TouristRecordMenuActions = ({
  recordType,
  id,
}: {
  recordType: TouristRecordType;
  id: string;
}) => {
  const { t } = useTranslation('mto');
  const { open } = useOpenRecord();
  const { remove, isPending } = useDeleteTouristRecords(recordType);

  return (
    <ContentRowMenu label={t('record-actions', 'Record actions')}>
      <DropdownMenu.Item onClick={() => open({ contentType: recordType, contentId: id })}>
        <IconEdit />
        {t('edit', 'Edit')}
      </DropdownMenu.Item>
      <DropdownMenu.Item variant="destructive" disabled={isPending} onClick={() => remove([id])}>
        <IconTrash />
        {t('delete', 'Delete')}
      </DropdownMenu.Item>
    </ContentRowMenu>
  );
};

export const TouristRecordMenu = ({
  recordType,
  id,
}: {
  recordType: TouristRecordType;
  id: string;
}) =>
  useMtoCan()('tourist_statistics.manage') ? (
    <TouristRecordMenuActions recordType={recordType} id={id} />
  ) : null;

const TouristCommandBar = ({ recordType }: { recordType: TouristRecordType }) => {
  const { remove, isPending } = useDeleteTouristRecords(recordType);

  return <RecordDeleteBar onDelete={remove} pending={isPending} />;
};

interface TouristListProps<T extends { id: string }> {
  recordType: TouristRecordType;
  label: string;
  path: string;
  icon: Icon;
  add: string;
  all: string;
  empty: string;
  fields: TListFilterField[];
  columns: RecordTableColumnDef<T>[];
  items: T[];
  totalCount?: number;
  loading: boolean;
  error: Error | null;
  hasNextPage: boolean;
  onFetchMore: () => void;
  stickyColumn: string;
}

export const TouristList = <T extends { id: string }>({
  recordType,
  label,
  path,
  icon,
  add,
  all,
  empty,
  fields,
  columns,
  items,
  totalCount,
  loading,
  error,
  hasNextPage,
  onFetchMore,
  stickyColumn,
}: TouristListProps<T>) => {
  const canManage = useMtoCan()('tourist_statistics.manage');
  const { openNew } = useOpenRecord();
  const statistic = useStatisticCrumb();

  return (
    <PageContainer>
      <ContentPageHeader
        items={[statistic, { label, to: path, icon }]}
        add={canManage ? { label: add, onClick: () => openNew(recordType) } : undefined}
      />
      <ViewBar recordType={recordType} allLabel={all}>
        <ListFilter
          id={recordType}
          recordType={recordType}
          fields={fields}
          totalCount={totalCount}
        />
      </ViewBar>
      <ListTable
        id={recordType}
        columns={canManage ? columns : columns.filter(({ id }) => id !== 'checkbox')}
        rows={items}
        loading={loading}
        error={error}
        hasNextPage={hasNextPage}
        onFetchMore={onFetchMore}
        stickyColumns={canManage ? ['more', 'checkbox', stickyColumn] : ['more', stickyColumn]}
        empty={empty}
      >
        {canManage && <TouristCommandBar recordType={recordType} />}
      </ListTable>
    </PageContainer>
  );
};
