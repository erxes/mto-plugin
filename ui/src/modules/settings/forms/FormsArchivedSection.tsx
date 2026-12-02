import { IconRestore, IconTrash } from '@tabler/icons-react';
import { Badge, Button, Collapsible, useFormat } from 'erxes-ui';
import { useSetAtom } from 'jotai';
import { useTranslation } from 'react-i18next';
import type { RegistrationMembershipTypeId } from '@/contacts/useContacts.ts';
import {
  archivedChange,
  archivedGroupChange,
  archivedTabChange,
  type FormChange,
} from './formFieldChanges.ts';
import { type ArchiveTarget, archiveTargetState } from './states.ts';
import type { ArchivedFormItem } from './archivedItems.ts';
import type { FormFields } from './useFields.ts';
import { useEditFormField } from './useFormFieldMutations.ts';

const ArchivedRow = ({
  item,
  disabled,
  onRestore,
  onDelete,
}: {
  item: ArchivedFormItem;
  disabled: boolean;
  onRestore: () => void;
  onDelete?: () => void;
}) => {
  const { t } = useTranslation('mto');
  const { date } = useFormat();

  return (
    <div className="flex items-center gap-3 px-3 py-2 text-sm">
      <span className="font-medium">{item.label}</span>
      {item.kind === 'group' && (
        <span className="text-muted-foreground">
          {item.builtIn
            ? t('settings.forms.archivedBuiltInGroup', 'Group')
            : t('settings.forms.archivedGroupDetail', 'Group · {{count}} questions', {
                count: item.count,
              })}
        </span>
      )}
      {item.kind === 'tab' && (
        <span className="text-muted-foreground">
          {item.builtIn
            ? t('settings.forms.archivedBuiltInTab', 'Tab')
            : t('settings.forms.archivedTabDetail', 'Tab · {{count}} groups', {
                count: item.count,
              })}
        </span>
      )}
      <span className="ml-auto text-muted-foreground">
        {t('settings.forms.archivedOn', 'Archived {{date}}', {
          date: date(item.archivedAt),
        })}
      </span>
      <Button variant="ghost" size="sm" disabled={disabled} onClick={onRestore}>
        <IconRestore />
        {t('settings.forms.restore', 'Restore')}
      </Button>
      {onDelete && (
        <Button variant="ghost" size="sm" tone="destructive" disabled={disabled} onClick={onDelete}>
          <IconTrash />
          {t('settings.forms.delete', 'Delete')}
        </Button>
      )}
    </div>
  );
};

const restoreOf = ({ kind, key }: ArchivedFormItem): FormChange => {
  if (kind === 'tab') return archivedTabChange(key, false);

  if (kind === 'group') return archivedGroupChange(key, false);

  return archivedChange([key], false);
};

const deleteOf = ({ kind, key, label }: ArchivedFormItem): ArchiveTarget => ({
  ...(kind === 'field' ? { kind: 'fields' as const, keys: [key] } : { kind, key }),
  label: `«${label}»`,
  archived: true,
});

export const FormsArchivedSection = ({
  type,
  fields,
}: {
  type: RegistrationMembershipTypeId;
  fields: FormFields;
}) => {
  const { t } = useTranslation('mto');
  const { mutate, isPending } = useEditFormField(type);
  const setTarget = useSetAtom(archiveTargetState);

  if (!fields.archived.length) return null;

  return (
    <Collapsible>
      <div className="flex items-center gap-1">
        <span className="size-7 shrink-0" />
        <Collapsible.Trigger
          render={<Button variant="secondary" tone="muted" className="w-full justify-start" />}
        >
          <Collapsible.TriggerIcon />
          {t('settings.forms.archived', 'Archived')}
          <Badge variant="secondary" className="ml-1">
            {fields.archived.length}
          </Badge>
        </Collapsible.Trigger>
        <span className="size-7 shrink-0" />
      </div>
      <Collapsible.Panel className="mt-2">
        <div className="flex flex-col divide-y rounded-md border">
          {fields.archived.map((item) => (
            <ArchivedRow
              key={`${item.kind}:${item.key}`}
              item={item}
              disabled={isPending}
              onRestore={() => mutate(restoreOf(item))}
              onDelete={item.builtIn ? undefined : () => setTarget(deleteOf(item))}
            />
          ))}
        </div>
      </Collapsible.Panel>
    </Collapsible>
  );
};
