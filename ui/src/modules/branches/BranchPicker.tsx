import { IconChevronDown } from '@tabler/icons-react';
import { Button, Combobox, EntityPicker, Popover } from 'erxes-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

export const BranchPicker = ({
  id,
  value,
  onChange,
  initial = [],
  branches,
}: {
  id?: string;
  value: string[];
  onChange: (ids: string[]) => void;
  initial?: { id: string; name: string }[];
  branches: { id: string; name: string }[];
}) => {
  const { t } = useTranslation('mto');
  const [open, setOpen] = useState(false);

  const branchOptions = branches.map(({ id: branchId, name }) => ({
    value: branchId,
    label: name,
  }));

  const options = [
    ...initial
      .filter((branch) => !branchOptions.some((option) => option.value === branch.id))
      .map((branch) => ({ value: branch.id, label: branch.name })),
    ...branchOptions,
  ];

  const labels = value.map(
    (branchId) => options.find((option) => option.value === branchId)?.label ?? branchId,
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        render={
          <Button id={id} type="button" variant="outline" className="w-full justify-between">
            <span className="truncate">
              {labels.join(', ') || t('choose-branch-associations', 'Choose branch associations')}
            </span>
            <IconChevronDown />
          </Button>
        }
      />
      <Combobox.Content>
        <EntityPicker
          items={options}
          itemKey={(item) => ({ id: item.value, label: item.label })}
          value={value}
          onValueChange={onChange}
          multiple
        />
      </Combobox.Content>
    </Popover>
  );
};
