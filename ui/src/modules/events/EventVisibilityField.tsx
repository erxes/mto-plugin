import { IconEye, IconLock } from '@tabler/icons-react';
import { PanelFormRow, Select } from 'erxes-ui';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BranchPicker } from '@/branches/BranchPicker.tsx';
import { type Event, useEventLabels } from './useEvents.ts';

export const EventVisibilityField = ({
  event,
  initial,
  privateOnly,
  branchIds,
  setBranchIds,
  branchesError,
  branches,
}: {
  event?: Event;
  initial?: Event['visibility'];
  privateOnly: boolean;
  branchIds: string[];
  setBranchIds: (value: string[]) => void;
  branchesError?: string;
  branches: { id: string; name: string }[];
}) => {
  const { t } = useTranslation('mto');
  const labels = useEventLabels();
  const id = useId();

  const [visibility, setVisibility] = useState(
    event?.visibility ?? initial ?? (privateOnly ? 'branch_members' : 'public'),
  );

  const options = Object.entries(labels.visibility).filter(
    ([key]) => !privateOnly || key === 'branch_members',
  );

  return (
    <>
      <PanelFormRow
        label={t('visibility', 'Visibility')}
        htmlFor={`${id}-visibility`}
        icon={IconEye}
      >
        <Select name="visibility" value={visibility} onValueChange={setVisibility}>
          <Select.Trigger id={`${id}-visibility`} variant="bordered">
            <Select.Value />
          </Select.Trigger>
          <Select.Content>
            {options.map(([key, label]) => (
              <Select.Item key={key} value={key}>
                {label}
              </Select.Item>
            ))}
          </Select.Content>
        </Select>
      </PanelFormRow>
      {visibility === 'branch_members' && (
        <PanelFormRow
          label={t('event-private-branches', 'Visible to branch associations')}
          htmlFor={`${id}-private-branches`}
          icon={IconLock}
          required
          error={branchesError}
        >
          <BranchPicker
            id={`${id}-private-branches`}
            value={branchIds}
            onChange={setBranchIds}
            initial={event?.privateBranches}
            branches={branches}
          />
        </PanelFormRow>
      )}
    </>
  );
};
