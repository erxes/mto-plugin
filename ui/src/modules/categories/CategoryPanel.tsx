import {
  IconCategory,
  IconDots,
  IconPhoto,
  IconProgressCheck,
  IconSitemap,
  IconTrash,
} from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Button,
  DropdownMenu,
  Input,
  PanelField,
  PanelFormLayout,
  PanelFormRow,
  PanelSection,
  Skeleton,
  Spinner,
  Switch,
  textOf,
  readImage,
  type TRecordDraftProps,
  type TRecordSlotProps,
} from 'erxes-ui';
import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LogoField, useLogoUpload } from '~/components/LogoField.tsx';
import { orpc } from '~/orpc.ts';
import { CategoryPicker } from './CategoryPicker.tsx';
import {
  type Category,
  useCategory,
  useCategoryAccess,
  useRemoveCategory,
} from './useCategories.ts';

type CategoryFormProps = {
  category?: Category;
  onCreated?: TRecordDraftProps['onCreated'];
  onCancel?: TRecordDraftProps['onCancel'];
};

const useCategoryForm = ({ category, onCreated, onCancel }: CategoryFormProps) => {
  const queryClient = useQueryClient();
  const form = useRef<HTMLFormElement>(null);
  const [parentId, setParentId] = useState(category?.parentId ?? null);
  const [isActive, setIsActive] = useState(category?.isActive ?? true);
  const image = useLogoUpload(category?.logo);

  const saved = (row: Category) => {
    queryClient.setQueryData(orpc.categories.get.queryKey({ input: { id: row.id } }), row);
    void queryClient.invalidateQueries({ queryKey: orpc.key() });
    onCreated?.(row.id);
  };

  const create = useMutation(orpc.categories.create.mutationOptions({ onSuccess: saved }));
  const update = useMutation(orpc.categories.update.mutationOptions({ onSuccess: saved }));

  const mutation = category ? update : create;
  const { error, isPending } = mutation;

  const save = (data: FormData) => {
    if (isPending || image.uploading) return;

    const fields = {
      nameEn: textOf(data.get('nameEn')).trim(),
      nameMn: textOf(data.get('nameMn')).trim(),
      parentId,
      isActive,
      logo: image.value,
    };

    if (category) update.mutate({ id: category.id, ...fields });
    else create.mutate(fields);
  };

  const cancel = () => {
    if (onCancel) return onCancel();
    form.current?.reset();
    setParentId(category?.parentId ?? null);
    setIsActive(category?.isActive ?? true);
    mutation.reset();
    image.reset();
  };

  return {
    form,
    save,
    cancel,
    parentId,
    setParentId,
    isActive,
    setIsActive,
    image,
    error,
    isPending,
  };
};

const CategoryForm = ({ category, onCreated, onCancel }: CategoryFormProps) => {
  const { t } = useTranslation('mto');
  const groupId = useId();

  const {
    form,
    save,
    cancel,
    parentId,
    setParentId,
    isActive,
    setIsActive,
    image,
    error,
    isPending,
  } = useCategoryForm({ category, onCreated, onCancel });

  const names = [
    { key: 'nameEn', label: t('name-en', 'Name (English)'), value: category?.nameEn },
    { key: 'nameMn', label: t('name-mn', 'Name (Mongolian)'), value: category?.nameMn },
  ];

  return (
    <form
      ref={form}
      onSubmit={(event) => {
        event.preventDefault();
        save(new FormData(event.currentTarget));
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      <PanelFormLayout onCancel={cancel} saving={isPending || image.uploading}>
        <PanelFormRow
          label={t('parent-category', 'Parent category')}
          icon={IconSitemap}
          htmlFor={`${groupId}-parent`}
        >
          <CategoryPicker
            id={`${groupId}-parent`}
            value={parentId ? [parentId] : []}
            onChange={(ids) => setParentId(ids[0] ?? null)}
            onlyParents
            excludeId={category?.id}
          />
        </PanelFormRow>
        {names.map(({ key, value, label }) => (
          <PanelFormRow
            key={key}
            label={label}
            icon={IconCategory}
            htmlFor={`${groupId}-${key}`}
            required
          >
            <Input
              name={key}
              id={`${groupId}-${key}`}
              defaultValue={value}
              maxLength={200}
              pattern=".*\S.*"
              required
              variant="bordered"
            />
          </PanelFormRow>
        ))}
        <LogoField label={t('logo', 'Logo')} icon={IconPhoto} image={image} />
        <PanelFormRow
          label={t('active', 'Active')}
          htmlFor={`${groupId}-active`}
          icon={IconProgressCheck}
        >
          <Switch id={`${groupId}-active`} checked={isActive} onCheckedChange={setIsActive} />
        </PanelFormRow>
        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error.message}
          </p>
        )}
      </PanelFormLayout>
    </form>
  );
};

export const CategoryNew = ({ onCreated, onCancel }: TRecordDraftProps) => {
  const { t } = useTranslation('mto');
  const access = useCategoryAccess();

  if (access.isPending) return <Spinner area="lg" />;

  return access.data?.canManage ? (
    <CategoryForm onCreated={onCreated} onCancel={onCancel} />
  ) : (
    <p role="alert" className="p-3 text-xs text-destructive">
      {access.error?.message ??
        t('manage-permission-required', 'You do not have permission to make this change.')}
    </p>
  );
};

export const CategoryTitle = ({ contentId }: TRecordSlotProps) => {
  const { i18n } = useTranslation('mto');
  const category = useCategory(contentId);

  if (category.isPending) return <Skeleton className="h-4 w-32" />;
  const name = i18n.language.startsWith('mn') ? category.data?.nameMn : category.data?.nameEn;

  return <span className="truncate">{name ?? category.error?.message}</span>;
};

export const CategoryDetail = ({ contentId }: TRecordSlotProps) => {
  const { t, i18n } = useTranslation('mto');
  const category = useCategory(contentId);
  const access = useCategoryAccess();

  if (category.isPending) return <Spinner area="lg" />;

  if (category.isError)
    return (
      <p role="alert" className="p-3 text-xs text-destructive">
        {category.error.message}
      </p>
    );

  const row = category.data;

  return (
    <PanelSection title={t('category', 'Category')}>
      {access.data?.canManage ? (
        <CategoryForm key={`${row.id}-${row.updatedAt.toISOString()}`} category={row} />
      ) : (
        <>
          <PanelField label={t('name-en', 'Name (English)')} icon={IconCategory}>
            {row.nameEn}
          </PanelField>
          <PanelField label={t('name-mn', 'Name (Mongolian)')} icon={IconCategory}>
            {row.nameMn}
          </PanelField>
          <PanelField label={t('parent-category', 'Parent category')} icon={IconSitemap}>
            {i18n.language.startsWith('mn') ? row.parentNameMn : row.parentNameEn}
          </PanelField>
          {row.logo && (
            <PanelField label={t('logo', 'Logo')} icon={IconPhoto}>
              <img
                src={readImage(row.logo)}
                alt={t('logo', 'Logo')}
                className="size-12 rounded border object-contain"
              />
            </PanelField>
          )}
          <PanelField label={t('active', 'Active')} icon={IconProgressCheck}>
            {row.isActive ? t('active', 'Active') : t('inactive', 'Inactive')}
          </PanelField>
        </>
      )}
    </PanelSection>
  );
};

export const CategoryActions = ({ contentId }: TRecordSlotProps) => {
  const { t } = useTranslation('mto');
  const access = useCategoryAccess();
  const { remove, isPending } = useRemoveCategory();

  if (!access.data?.canManage) return null;

  return (
    <DropdownMenu>
      <DropdownMenu.Trigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t('category-actions', 'Category actions')}
          />
        }
      >
        <IconDots />
      </DropdownMenu.Trigger>
      <DropdownMenu.Content align="end">
        <DropdownMenu.Item disabled={isPending} onClick={() => remove(contentId)}>
          <IconTrash />
          {t('delete-category', 'Delete category')}
        </DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu>
  );
};
