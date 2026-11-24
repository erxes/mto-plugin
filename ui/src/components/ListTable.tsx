import { messageOf } from '@erxes/core-contract/client';
import { IconInbox } from '@tabler/icons-react';
import {
  Empty,
  ListFilterEmpty,
  RecordTable,
  type RecordTableColumnDef,
  useListFilterParams,
} from 'erxes-ui';
import type { ReactNode } from 'react';

const EmptyList = ({ title }: { title: string }) => (
  <Empty className="pointer-events-none absolute inset-x-0 top-2/5">
    <Empty.Header>
      <Empty.Media variant="icon">
        <IconInbox />
      </Empty.Media>
      <Empty.Title>{title}</Empty.Title>
    </Empty.Header>
  </Empty>
);

export const ListTable = <T extends { id: string }>({
  id,
  columns,
  rows,
  loading,
  error,
  hasNextPage,
  onFetchMore,
  empty,
  stickyColumns,
  children,
}: {
  id: string;
  columns: RecordTableColumnDef<T>[];
  rows: T[];
  loading: boolean;
  error: Error | null;
  hasNextPage: boolean;
  onFetchMore: () => void;
  empty: string;
  stickyColumns: string[];
  children?: ReactNode;
}) => {
  const filters = useListFilterParams();
  const tableId = `mto_${id}`;

  if (error) {
    return (
      <p role="alert" className="m-3 text-sm text-destructive-text">
        {messageOf(error)}
      </p>
    );
  }

  return (
    <RecordTable.Provider
      key={JSON.stringify(filters)}
      columns={columns}
      data={rows}
      stickyColumns={stickyColumns}
      className="m-3"
      tableId={tableId}
    >
      <RecordTable.CursorProvider
        dataLength={rows.length}
        loading={loading}
        hasNextPage={hasNextPage}
        sessionKey={filters.search || filters.filter ? undefined : tableId}
      >
        <RecordTable>
          <RecordTable.Header />
          <RecordTable.Body>
            {loading ? <RecordTable.RowSkeleton rows={32} /> : <RecordTable.RowList />}
            <RecordTable.CursorForwardSkeleton handleFetchMore={onFetchMore} />
          </RecordTable.Body>
        </RecordTable>
      </RecordTable.CursorProvider>
      {!loading && !rows.length && <ListFilterEmpty fallback={<EmptyList title={empty} />} />}
      {children}
    </RecordTable.Provider>
  );
};
