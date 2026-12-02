import { IconPlus } from '@tabler/icons-react';
import { Button, Sheet, toast } from 'erxes-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  type RegistrationMembershipTypeId,
  useRegistrationTypeLabels,
} from '@/contacts/useContacts.ts';
import { CUSTOM_GROUP_LIMIT } from './constants.ts';
import { customGroupChange } from './formFieldChanges.ts';
import { FormFieldGroupForm } from './FormFieldGroupForm.tsx';
import { newCustomGroupKey } from './formFieldSchema.ts';
import type { FormFields } from './useFields.ts';
import { useEditFormField } from './useFormFieldMutations.ts';

export const AddFormFieldGroup = ({
  type,
  fields,
}: {
  type: RegistrationMembershipTypeId;
  fields: FormFields;
}) => {
  const { t } = useTranslation('mto');
  const labels = useRegistrationTypeLabels();
  const [open, setOpen] = useState(false);
  const { mutate, isPending } = useEditFormField(type);

  const tabs = fields.tabs
    .filter(({ groupable }) => groupable)
    .map(({ key, title }) => ({ key, label: title }));

  const toggle = (next: boolean) => {
    if (next && (fields.form.customGroups ?? []).length >= CUSTOM_GROUP_LIMIT) {
      toast({
        title: t(
          'settings.forms.customGroupLimit',
          'A form can have at most {{limit}} added groups',
          { limit: CUSTOM_GROUP_LIMIT },
        ),
        variant: 'warning',
      });

      return;
    }

    setOpen(next);
  };

  if (!tabs.length) return null;

  return (
    <Sheet
      open={open}
      onOpenChange={(next, details) => {
        if (details.reason === 'escape-key') details.cancel();
        else toggle(next);
      }}
    >
      <Sheet.Trigger render={<Button variant="secondary" />}>
        <IconPlus />
        {t('settings.forms.addGroup', 'Add group')}
      </Sheet.Trigger>
      <Sheet.View>
        {open && (
          <FormFieldGroupForm
            mode={{ custom: { isEdit: false, tabs } }}
            description={labels[type]}
            defaultValues={{ mn: '', en: '', tab: '' }}
            loading={isPending}
            onSubmit={({ mn, en, tab }) =>
              mutate(
                customGroupChange({
                  key: newCustomGroupKey(fields.form),
                  tab,
                  label: { mn: mn.trim(), en: en.trim() },
                }),
                { onSuccess: () => setOpen(false) },
              )
            }
            onCancel={() => setOpen(false)}
          />
        )}
      </Sheet.View>
    </Sheet>
  );
};
