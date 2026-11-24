import { memberQueries } from '@erxes/core-contract/client';
import { IconChevronDown, IconId, IconUsersGroup } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import {
  Button,
  Combobox,
  EntityPicker,
  memberName,
  PanelFormRow,
  Popover,
  useMembersById,
} from 'erxes-ui';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import {
  REGISTRATION_MEMBERSHIP_TYPE_IDS,
  type RegistrationMembershipTypeId,
  useRegistrationTypeLabels,
} from '@/contacts/useContacts.ts';

type Option<Id extends string> = { id: Id; label: string };

const BranchPicker = <Id extends string>({
  id,
  label,
  items,
  value,
  onChange,
  loading,
  error,
}: {
  id: string;
  label: string;
  items: Option<Id>[];
  value: Id[];
  onChange: (ids: Id[]) => void;
  loading?: boolean;
  error?: Error | null;
}) => (
  <Popover>
    <Popover.Trigger
      render={
        <Button id={id} type="button" variant="outline" className="w-full justify-between">
          <span className="truncate">{label}</span>
          <IconChevronDown />
        </Button>
      }
    />
    <Combobox.Content>
      <EntityPicker
        items={items}
        itemKey={(item) => item}
        value={value}
        onValueChange={onChange}
        multiple
        loading={loading}
        error={error}
      />
    </Combobox.Content>
  </Popover>
);

const ManagerPicker = ({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string[];
  onChange: (ids: string[]) => void;
}) => {
  const { t } = useTranslation('mto');
  const team = useQuery(memberQueries.team);
  const selected = useMembersById(value, memberQueries);

  const memberLabel = (memberId: string) => {
    const member = selected.get(memberId);

    return member ? memberName(member) : memberId;
  };

  const items = new Map(value.map((memberId) => [memberId, memberLabel(memberId)]));

  for (const member of team.data?.data ?? []) items.set(member.id, memberName(member));

  return (
    <BranchPicker
      id={id}
      label={value.map(memberLabel).join(', ') || t('select-branch-managers', 'Select managers')}
      items={Array.from(items, ([memberId, label]) => ({ id: memberId, label }))}
      value={value}
      onChange={onChange}
      loading={team.isPending}
      error={team.error}
    />
  );
};

const membershipTypeIds = Object.values(REGISTRATION_MEMBERSHIP_TYPE_IDS).flat();

export const branchMembershipTypes = (allowed?: string[] | null) =>
  allowed ? membershipTypeIds.filter((type) => allowed.includes(type)) : null;

export const BranchAccessFields = ({
  managerUserIds,
  onManagersChange,
  allowedMembershipTypeIds,
  onMembershipTypesChange,
}: {
  managerUserIds: string[];
  onManagersChange: (ids: string[]) => void;
  allowedMembershipTypeIds: RegistrationMembershipTypeId[] | null;
  onMembershipTypesChange: (ids: RegistrationMembershipTypeId[]) => void;
}) => {
  const { t } = useTranslation('mto');
  const labels = useRegistrationTypeLabels();
  const id = useId();
  const picked = allowedMembershipTypeIds ?? membershipTypeIds;

  const eligibilityLabel = allowedMembershipTypeIds
    ? picked.map((type) => labels[type]).join(', ') ||
      t('no-membership-types', 'No membership types')
    : t('all-membership-types', 'All membership types');

  return (
    <>
      <PanelFormRow
        label={t('branch-managers', 'Branch managers')}
        icon={IconUsersGroup}
        htmlFor={`${id}-managers`}
      >
        <ManagerPicker id={`${id}-managers`} value={managerUserIds} onChange={onManagersChange} />
      </PanelFormRow>
      <PanelFormRow
        label={t('branch-eligible-membership-types', 'Eligible membership types')}
        icon={IconId}
        htmlFor={`${id}-membership-types`}
      >
        <BranchPicker
          id={`${id}-membership-types`}
          label={eligibilityLabel}
          items={membershipTypeIds.map((type) => ({ id: type, label: labels[type] }))}
          value={picked}
          onChange={onMembershipTypesChange}
        />
      </PanelFormRow>
    </>
  );
};
