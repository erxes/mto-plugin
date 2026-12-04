import { IconEyeOff, IconTrash } from '@tabler/icons-react';
import { Button, CommandBar, Separator } from 'erxes-ui';
import { useAtom } from 'jotai';
import { useTranslation } from 'react-i18next';
import type { RegistrationMembershipTypeId } from '@/contacts/useContacts.ts';
import { useOpenArchiveTarget } from './FormFieldArchiveDialog.tsx';
import { hiddenChange } from './formFieldChanges.ts';
import { selectedFieldIdsState } from './states.ts';
import { type FormFields, formDependents } from './useFields.ts';
import { useEditFormField } from './useFormFieldMutations.ts';

export const FormsCommandBar = ({
  type,
  fields,
}: {
  type: RegistrationMembershipTypeId;
  fields: FormFields;
}) => {
  const { t } = useTranslation('mto');
  const [selected, setSelected] = useAtom(selectedFieldIdsState);
  const { mutate, isPending } = useEditFormField(type);
  const openArchive = useOpenArchiveTarget();

  const rows = fields.tabs
    .flatMap(({ groups }) => groups)
    .flatMap(({ rows: groupRows }) => groupRows)
    .filter(({ id, editable }) => editable && selected[id]);

  const custom = rows.filter((row) => row.custom);
  const hideable = rows.filter((row) => !row.custom && !row.hidden && row.lock === undefined);
  const keys = [...new Set(custom.flatMap((row) => row.keys))];

  const hide = () => mutate(hiddenChange(hideable), { onSuccess: () => setSelected({}) });

  const remove = () => {
    openArchive(
      {
        kind: 'fields',
        keys,
        label: t('settings.forms.nQuestions', '{{count}} questions', { count: keys.length }),
      },
      formDependents(fields, keys),
    );
    setSelected({});
  };

  return (
    <CommandBar open={rows.length > 0}>
      <CommandBar.Bar>
        <CommandBar.Value>
          {t('settings.forms.nSelected', '{{count}} selected', { count: rows.length })}
        </CommandBar.Value>
        <Separator.Inline />
        <Button variant="secondary" disabled={isPending || !hideable.length} onClick={hide}>
          <IconEyeOff />
          {t('settings.forms.hide', 'Hide')}
        </Button>
        <Button variant="secondary" disabled={!custom.length} onClick={remove}>
          <IconTrash />
          {t('settings.forms.remove', 'Remove')}
        </Button>
      </CommandBar.Bar>
    </CommandBar>
  );
};
