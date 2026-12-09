import { isDefinedError } from '@orpc/client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  PanelFormLayout,
  PanelSection,
  Skeleton,
  Spinner,
  toast,
  type TRecordDraftProps,
  type TRecordSlotProps,
} from 'erxes-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMtoCan } from '~/hooks/useMtoCan.ts';
import { orpc } from '~/orpc.ts';
import { BranchAccessFields, branchMembershipTypes } from './BranchAccessFields.tsx';
import {
  BranchNameRow,
  BranchOwnRows,
  ContactRows,
  fieldsOf,
  KindRows,
  ownFieldsOf,
} from './BranchDetailFields.tsx';
import { BranchReadOnly } from './BranchReadOnlyFields.tsx';
import { BranchWebsiteFields } from './BranchWebsiteFields.tsx';
import { type Branch, useBranch } from './useBranches.ts';

const BranchForm = ({
  branch,
  ownOnly,
  onSaved,
  onCancel,
}: {
  branch?: Branch;
  /** A branch manager's own branch: only its contacts and website profile change. */
  ownOnly?: boolean;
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

        const form = new FormData(event.currentTarget);
        const fields = { ...fieldsOf(form, branch), managerUserIds, allowedMembershipTypeIds };

        if (!branch) create.mutate(fields);
        else update.mutate({ id: branch.id, ...(ownOnly ? ownFieldsOf(form, branch) : fields) });
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      <PanelFormLayout
        onCancel={cancel}
        saving={isPending}
        saveLabel={branch ? t('save', 'Save') : t('add-branch', 'Add branch')}
      >
        {ownOnly && branch ? (
          <BranchOwnRows branch={branch} />
        ) : (
          <>
            <BranchNameRow value={branch?.name} takenName={takenName} />
            <KindRows branch={branch} />
            <ContactRows branch={branch} />
            <BranchAccessFields
              managerUserIds={managerUserIds}
              onManagersChange={setManagerUserIds}
              allowedMembershipTypeIds={allowedMembershipTypeIds}
              onMembershipTypesChange={setAllowedMembershipTypeIds}
            />
          </>
        )}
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
  const can = useMtoCan();
  const canManage = can('branch.manage');

  if (branch.isPending) return <Spinner area="lg" />;

  if (branch.isError) {
    return (
      <p role="alert" className="p-3 text-xs text-destructive">
        {branch.error.message}
      </p>
    );
  }

  if (canManage || can('branch.manage_own')) {
    return (
      <PanelSection title={t('branch', 'Branch')}>
        <BranchForm
          key={`${branch.data.id}:${branch.data.updatedAt.toISOString()}`}
          branch={branch.data}
          ownOnly={!canManage}
        />
      </PanelSection>
    );
  }

  return (
    <BranchReadOnly branch={branch.data} contacts={<ContactRows branch={branch.data} readOnly />} />
  );
};
