import { IconChevronDown } from '@tabler/icons-react';
import { Button, Combobox, EntityPicker, Popover } from 'erxes-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { categoryLabel, useCategoryOptions } from './useCategories.ts';

export const CategoryPicker = ({
  id,
  value,
  onChange,
  multiple = false,
  onlyParents = false,
  excludeId,
}: {
  id?: string;
  value: string[];
  onChange: (ids: string[]) => void;
  multiple?: boolean;
  onlyParents?: boolean;
  excludeId?: string;
}) => {
  const { t, i18n } = useTranslation('mto');
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const choices = useCategoryOptions({ search, onlyParents }, open);
  const selected = useCategoryOptions({ ids: value }, value.length > 0);

  const none = multiple
    ? t('select-categories', 'Select categories')
    : t('no-parent', 'No parent category');

  const mongolian = i18n.language.startsWith('mn');
  const results = (choices.data ?? []).filter((item) => item.id !== excludeId);
  const labels = (selected.data ?? []).map((item) => categoryLabel(item, mongolian));

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        render={
          <Button id={id} type="button" variant="outline" className="w-full justify-between">
            <span className="truncate">{labels.join(', ') || none}</span>
            <IconChevronDown />
          </Button>
        }
      />
      <Combobox.Content>
        <EntityPicker
          items={results}
          itemKey={(item) => ({ id: item.id, label: categoryLabel(item, mongolian) })}
          value={value}
          onValueChange={(ids) => {
            onChange(ids);

            if (!multiple) setOpen(false);
          }}
          onSearchChange={setSearch}
          multiple={multiple}
          noneLabel={multiple ? undefined : none}
          loading={choices.isPending}
          error={choices.error}
        />
      </Combobox.Content>
    </Popover>
  );
};
