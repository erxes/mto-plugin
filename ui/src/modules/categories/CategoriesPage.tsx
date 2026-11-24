import {
  IconCalendar,
  IconCalendarEvent,
  IconCategory,
  IconCornerDownRight,
  IconProgressCheck,
  IconSitemap,
  IconTrash,
} from '@tabler/icons-react';
import {
  Badge,
  DropdownMenu,
  ListFilter,
  PageContainer,
  RecordTable,
  RecordTableInlineCell,
  type RecordTableColumnDef,
  type TListFilterField,
  useFormat,
  useListFilterParams,
  useOpenRecord,
  ViewBar,
} from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { RecordLinkCell } from '~/components/RecordLinkCell.tsx';
import { ContentRowMenu } from '~/components/ContentRowMenu.tsx';
import { ContentPageHeader } from '~/components/ContentPageHeader.tsx';
import { ListTable } from '~/components/ListTable.tsx';
import {
  CATEGORY_TYPE,
  type Category,
  useCategories,
  useCategoryAccess,
  useCategoryOptions,
  useRemoveCategory,
} from './useCategories.ts';

const CategoryName = ({ category }: { category: Category }) => {
  const { i18n } = useTranslation('mto');
  const mongolian = i18n.language.startsWith('mn');

  return (
    <RecordLinkCell contentType={CATEGORY_TYPE} id={category.id}>
      {category.parentId && <IconCornerDownRight />}
      <span className="truncate">{mongolian ? category.nameMn : category.nameEn}</span>
      <span className="truncate text-muted-foreground">
        {mongolian ? category.nameEn : category.nameMn}
      </span>
    </RecordLinkCell>
  );
};

const CategoryMore = ({ id }: { id: string }) => {
  const { t } = useTranslation('mto');
  const { open } = useOpenRecord();

  const access = useCategoryAccess();
  const { remove, isPending } = useRemoveCategory();

  return (
    <ContentRowMenu label={t('category-actions', 'Category actions')}>
      <DropdownMenu.Item onClick={() => open({ contentType: CATEGORY_TYPE, contentId: id })}>
        {t('open-category', 'Open category')}
      </DropdownMenu.Item>
      {access.data?.canManage && (
        <DropdownMenu.Item variant="destructive" disabled={isPending} onClick={() => remove(id)}>
          <IconTrash />
          {t('delete-category', 'Delete category')}
        </DropdownMenu.Item>
      )}
    </ContentRowMenu>
  );
};

const useColumns = (): RecordTableColumnDef<Category>[] => {
  const { t, i18n } = useTranslation('mto');
  const { date } = useFormat();
  const mongolian = i18n.language.startsWith('mn');

  return [
    {
      id: 'more',
      size: 33,
      header: () => <RecordTable.ColumnSelector />,
      cell: ({ row }) => <CategoryMore id={row.original.id} />,
    },
    {
      id: 'name',
      size: 300,
      header: () => <RecordTable.InlineHead label={t('name', 'Name')} icon={IconCategory} />,
      cell: ({ row }) => <CategoryName category={row.original} />,
    },
    {
      id: 'parent',
      size: 200,
      header: () => (
        <RecordTable.InlineHead
          label={t('parent-category', 'Parent category')}
          icon={IconSitemap}
        />
      ),
      cell: ({ row }) => (
        <RecordTableInlineCell>
          <span className="truncate">
            {mongolian ? row.original.parentNameMn : row.original.parentNameEn}
          </span>
        </RecordTableInlineCell>
      ),
    },
    {
      id: 'active',
      size: 110,
      header: () => (
        <RecordTable.InlineHead label={t('status', 'Status')} icon={IconProgressCheck} />
      ),
      cell: ({ row }) => (
        <Badge variant={row.original.isActive ? 'success' : 'secondary'}>
          {row.original.isActive ? t('active', 'Active') : t('inactive', 'Inactive')}
        </Badge>
      ),
    },
    {
      id: 'createdAt',
      size: 140,
      header: () => (
        <RecordTable.InlineHead label={t('created-at', 'Created at')} icon={IconCalendar} />
      ),
      cell: ({ row }) => (
        <RecordTableInlineCell variant="muted">
          {date(row.original.createdAt)}
        </RecordTableInlineCell>
      ),
    },
  ];
};

const useFilterFields = (): TListFilterField[] => {
  const { t, i18n } = useTranslation('mto');
  const { data: parents } = useCategoryOptions({ onlyParents: true });

  return [
    {
      path: 'subject.nameEn',
      label: t('name-en', 'Name (English)'),
      type: 'text',
      icon: IconCategory,
    },
    {
      path: 'subject.nameMn',
      label: t('name-mn', 'Name (Mongolian)'),
      type: 'text',
      icon: IconCategory,
    },
    {
      path: 'subject.parentId',
      label: t('parent-category', 'Parent category'),
      type: 'select',
      icon: IconSitemap,
      options: (parents ?? []).map((row) => ({
        value: row.id,
        label: i18n.language.startsWith('mn') ? row.nameMn : row.nameEn,
      })),
    },
    {
      path: 'subject.isActive',
      label: t('active', 'Active'),
      type: 'boolean',
      icon: IconProgressCheck,
    },
  ];
};

export const CategoriesPage = () => {
  const { t } = useTranslation('mto');
  const { openNew } = useOpenRecord();
  const access = useCategoryAccess();
  const filters = useListFilterParams();
  const { data, isPending, error, hasNextPage, fetchNextPage } = useCategories(filters);
  const rows = data?.pages.flatMap((page) => page.items) ?? [];
  const columns = useColumns();

  const fields = useFilterFields();

  return (
    <PageContainer>
      <ContentPageHeader
        items={[
          { to: '/mto/events', label: t('events', 'Events'), icon: IconCalendarEvent },
          { to: '/mto/categories', label: t('categories', 'Categories'), icon: IconCategory },
        ]}
        add={
          access.data?.canManage
            ? { label: t('add-category', 'Add category'), onClick: () => openNew(CATEGORY_TYPE) }
            : undefined
        }
      />
      <ViewBar recordType={CATEGORY_TYPE} allLabel={t('all-categories', 'All categories')}>
        <ListFilter
          id="mto-categories"
          recordType={CATEGORY_TYPE}
          fields={fields}
          totalCount={data?.pages[0]?.totalCount}
        />
      </ViewBar>
      <ListTable
        id="categories"
        columns={columns}
        rows={rows}
        stickyColumns={['more', 'name']}
        error={error}
        loading={isPending}
        hasNextPage={hasNextPage}
        onFetchMore={() => void fetchNextPage({ cancelRefetch: false })}
        empty={t('no-categories', 'No categories yet')}
      />
    </PageContainer>
  );
};
