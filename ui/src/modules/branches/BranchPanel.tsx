import { isDefinedError } from '@orpc/client';
import {
  IconCategory,
  IconLetterCase,
  IconMail,
  IconPhone,
  IconShieldCheck,
  IconUser,
  IconUserStar,
  IconWorld,
} from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Input,
  PanelField,
  PanelFormLayout,
  PanelFormRow,
  PanelSection,
  Select,
  Skeleton,
  Spinner,
  textOf,
  toast,
  type TRecordDraftProps,
  type TRecordSlotProps,
} from 'erxes-ui';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMtoCan } from '~/hooks/useMtoCan.ts';
import { orpc } from '~/orpc.ts';
import { BranchAccessFields, branchMembershipTypes } from './BranchAccessFields.tsx';
import { BranchWebsiteFields } from './BranchWebsiteFields.tsx';
import { branchProfileOf } from './branchWebsiteProfile.ts';
import {
  type Branch,
  BRANCH_CATEGORIES,
  BRANCH_RIGHTS,
  useBranch,
  useBranchLabels,
} from './useBranches.ts';

const KindRows = ({ branch }: { branch?: Branch }) => {
  const { t } = useTranslation('mto');
  const labels = useBranchLabels();
  const id = useId();

  return (
    <>
      <PanelFormRow
        label={t('category', 'Category')}
        icon={IconCategory}
        htmlFor={`${id}-category`}
        required
      >
        <Select name="category" defaultValue={branch?.category ?? 'market'}>
          <Select.Trigger id={`${id}-category`} variant="bordered">
            <Select.Value />
          </Select.Trigger>
          <Select.Content>
            {BRANCH_CATEGORIES.map((value) => (
              <Select.Item key={value} value={value}>
                {labels.category[value]}
              </Select.Item>
            ))}
          </Select.Content>
        </Select>
      </PanelFormRow>
      <PanelFormRow
        label={t('rights', 'Rights')}
        icon={IconShieldCheck}
        htmlFor={`${id}-rights`}
        required
      >
        <Select name="rights" defaultValue={branch?.rights ?? 'full'}>
          <Select.Trigger id={`${id}-rights`} variant="bordered">
            <Select.Value />
          </Select.Trigger>
          <Select.Content>
            {BRANCH_RIGHTS.map((value) => (
              <Select.Item key={value} value={value}>
                {labels.rights[value]}
              </Select.Item>
            ))}
          </Select.Content>
        </Select>
      </PanelFormRow>
    </>
  );
};

const ContactRows = ({ branch, readOnly }: { branch?: Branch; readOnly?: boolean }) => {
  const { t } = useTranslation('mto');
  const id = useId();

  const fields = [
    { name: 'leaderName', label: t('leader', 'Leader'), icon: IconUserStar },
    { name: 'leaderPhone', label: t('leader-phone', 'Leader phone'), icon: IconPhone, type: 'tel' },
    { name: 'contactName', label: t('contact-person', 'Contact person'), icon: IconUser },
    {
      name: 'contactPhone',
      label: t('contact-phone', 'Contact phone'),
      icon: IconPhone,
      type: 'tel',
    },
    { name: 'email', label: t('email', 'Email'), icon: IconMail, type: 'email' },
    { name: 'website', label: t('website', 'Website'), icon: IconWorld },
  ] as const;

  return fields.map((field) =>
    readOnly ? (
      <PanelField key={field.name} label={field.label} icon={field.icon}>
        {branch?.[field.name]}
      </PanelField>
    ) : (
      <PanelFormRow
        key={field.name}
        label={field.label}
        icon={field.icon}
        htmlFor={`${id}-${field.name}`}
      >
        <Input
          id={`${id}-${field.name}`}
          name={field.name}
          type={'type' in field ? field.type : 'text'}
          maxLength={field.name === 'email' ? 254 : 200}
          defaultValue={branch?.[field.name]}
          variant="bordered"
          text="sm"
        />
      </PanelFormRow>
    ),
  );
};

const fieldsOf = (form: FormData, branch?: Branch) => ({
  name: textOf(form.get('name')).trim(),
  category: BRANCH_CATEGORIES.find((value) => value === form.get('category')) ?? 'market',
  rights: BRANCH_RIGHTS.find((value) => value === form.get('rights')) ?? 'full',
  email: textOf(form.get('email')).trim(),
  leaderName: textOf(form.get('leaderName')).trim(),
  leaderPhone: textOf(form.get('leaderPhone')).trim(),
  contactName: textOf(form.get('contactName')).trim(),
  contactPhone: textOf(form.get('contactPhone')).trim(),
  website: textOf(form.get('website')).trim(),
  websiteProfile: branchProfileOf(form, branch?.websiteProfile),
});

const BranchNameRow = ({ value, takenName }: { value?: string; takenName: string | null }) => {
  const { t } = useTranslation('mto');
  const id = useId();

  return (
    <PanelFormRow
      label={t('name', 'Name')}
      icon={IconLetterCase}
      htmlFor={id}
      required
      error={
        takenName === null
          ? undefined
          : t('branch-name-taken', 'Another branch is already called {{name}}.', {
              name: takenName,
            })
      }
    >
      <Input
        id={id}
        name="name"
        required
        maxLength={200}
        pattern=".*\S.*"
        defaultValue={value}
        placeholder={t('name', 'Name')}
        aria-invalid={takenName !== null}
        variant="bordered"
        text="sm"
      />
    </PanelFormRow>
  );
};

const BranchForm = ({
  branch,
  onSaved,
  onCancel,
}: {
  branch?: Branch;
  onSaved?: (branch: Branch) => void;
  onCancel?: () => void;
}) => {
  const { t } = useTranslation('mto');
  const queryClient = useQueryClient();
  const [revision, setRevision] = useState(0);
  const [managerUserIds, setManagerUserIds] = useState(branch?.managerUserIds ?? []);

  const [allowedMembershipTypeIds, setAllowedMembershipTypeIds] = useState(() =>
    branchMembershipTypes(branch?.allowedMembershipTypeIds),
  );

  const onSuccess = (saved: Branch) => {
    queryClient.setQueryData(orpc.branches.get.queryKey({ input: { id: saved.id } }), saved);
    void queryClient.invalidateQueries({ queryKey: orpc.key() });
    toast({ title: t('saved', 'Saved') });
    onSaved?.(saved);
  };

  const create = useMutation(orpc.branches.create.mutationOptions({ onSuccess }));
  const update = useMutation(orpc.branches.update.mutationOptions({ onSuccess }));
  const mutation = branch ? update : create;
  const { error, isPending } = mutation;

  const takenName =
    isDefinedError(error) && error.code === 'BRANCH_NAME_TAKEN' ? error.data.name : null;

  const cancel = () => {
    if (onCancel) return onCancel();
    mutation.reset();
    setManagerUserIds(branch?.managerUserIds ?? []);
    setAllowedMembershipTypeIds(branchMembershipTypes(branch?.allowedMembershipTypeIds));
    setRevision((value) => value + 1);
  };

  return (
    <form
      key={revision}
      onSubmit={(event) => {
        event.preventDefault();

        if (isPending) return;

        const fields = {
          ...fieldsOf(new FormData(event.currentTarget), branch),
          managerUserIds,
          allowedMembershipTypeIds,
        };

        if (branch) update.mutate({ id: branch.id, ...fields });
        else create.mutate(fields);
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      <PanelFormLayout
        onCancel={cancel}
        saving={isPending}
        saveLabel={branch ? t('save', 'Save') : t('add-branch', 'Add branch')}
      >
        <BranchNameRow value={branch?.name} takenName={takenName} />
        <KindRows branch={branch} />
        <ContactRows branch={branch} />
        <BranchAccessFields
          managerUserIds={managerUserIds}
          onManagersChange={setManagerUserIds}
          allowedMembershipTypeIds={allowedMembershipTypeIds}
          onMembershipTypesChange={setAllowedMembershipTypeIds}
        />
        <BranchWebsiteFields profile={branch?.websiteProfile} />
        {error && takenName === null && (
          <p role="alert" className="text-xs text-destructive">
            {error.message}
          </p>
        )}
      </PanelFormLayout>
    </form>
  );
};

export const BranchNew = ({ onCreated, onCancel }: TRecordDraftProps) => {
  const { t } = useTranslation('mto');
  const canManage = useMtoCan()('branch.manage');

  return canManage ? (
    <BranchForm onSaved={(branch) => onCreated(branch.id)} onCancel={onCancel} />
  ) : (
    <p role="alert" className="p-3 text-xs text-destructive">
      {t('manage-permission-required', 'You do not have permission to make this change.')}
    </p>
  );
};

export const BranchTitle = ({ contentId }: TRecordSlotProps) => {
  const branch = useBranch(contentId);

  if (branch.isPending) return <Skeleton className="h-4 w-32" />;

  return <span className="truncate">{branch.data?.name ?? branch.error?.message}</span>;
};

export const BranchDetail = ({ contentId }: TRecordSlotProps) => {
  const { t } = useTranslation('mto');
  const branch = useBranch(contentId);
  const labels = useBranchLabels();
  const canManage = useMtoCan()('branch.manage');

  if (branch.isPending) return <Spinner area="lg" />;

  if (branch.isError) {
    return (
      <p role="alert" className="p-3 text-xs text-destructive">
        {branch.error.message}
      </p>
    );
  }

  return (
    <PanelSection title={t('branch', 'Branch')}>
      {canManage ? (
        <BranchForm
          key={`${branch.data.id}:${branch.data.updatedAt.toISOString()}`}
          branch={branch.data}
        />
      ) : (
        <>
          <PanelField label={t('name', 'Name')} icon={IconLetterCase}>
            {branch.data.name}
          </PanelField>
          <PanelField label={t('category', 'Category')} icon={IconCategory}>
            {labels.category[branch.data.category]}
          </PanelField>
          <PanelField label={t('rights', 'Rights')} icon={IconShieldCheck}>
            {labels.rights[branch.data.rights]}
          </PanelField>
          <ContactRows branch={branch.data} readOnly />
        </>
      )}
    </PanelSection>
  );
};
