import { Select } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { useBranchOptions } from '@/branches/useBranches.ts';
import {
  type ContactType,
  REGISTRATION_MEMBERSHIP_TYPE_IDS,
  type RegistrationMembershipTypeId,
  useRegistrationTypeLabels,
} from './useContacts.ts';

export const NO_BRANCH = 'none';

export const BranchSelect = ({
  id,
  name,
  value,
  label,
  disabled,
  onValueChange,
}: {
  id?: string;
  name?: string;
  value?: string | null;
  label?: string | null;
  disabled?: boolean;
  onValueChange?: (branchId: string | null) => void;
}) => {
  const { t } = useTranslation('mto');
  const branches = useBranchOptions();

  const currentBranch =
    value && label && !branches.some((branch) => branch.value === value) ? [{ value, label }] : [];

  return (
    <Select
      name={name}
      value={onValueChange ? (value ?? NO_BRANCH) : undefined}
      defaultValue={NO_BRANCH}
      disabled={disabled}
      onValueChange={(next) => onValueChange?.(next === NO_BRANCH ? null : next)}
    >
      <Select.Trigger id={id} variant="bordered">
        <Select.Value />
      </Select.Trigger>
      <Select.Content>
        <Select.Item value={NO_BRANCH}>{t('no-branch', 'No branch')}</Select.Item>
        {[...currentBranch, ...branches].map((branch) => (
          <Select.Item key={branch.value} value={branch.value}>
            {branch.label}
          </Select.Item>
        ))}
      </Select.Content>
    </Select>
  );
};

export const RegistrationTypeSelect = ({
  contactType,
  id,
  ...props
}: {
  contactType: ContactType;
  id?: string;
  name?: string;
  value?: RegistrationMembershipTypeId;
  defaultValue?: RegistrationMembershipTypeId;
  disabled?: boolean;
  onValueChange?: (membershipTypeId: RegistrationMembershipTypeId) => void;
}) => {
  const labels = useRegistrationTypeLabels();

  return (
    <Select {...props}>
      <Select.Trigger id={id} variant="bordered">
        <Select.Value />
      </Select.Trigger>
      <Select.Content>
        {REGISTRATION_MEMBERSHIP_TYPE_IDS[contactType].map((value) => (
          <Select.Item key={value} value={value}>
            {labels[value]}
          </Select.Item>
        ))}
      </Select.Content>
    </Select>
  );
};
