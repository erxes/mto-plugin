import { IconPlus } from '@tabler/icons-react';
import { Button, Sheet, toast } from 'erxes-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  type RegistrationMembershipTypeId,
  useRegistrationTypeLabels,
} from '@/contacts/useContacts.ts';
import { CUSTOM_TAB_LIMIT } from './constants.ts';
import { customTabChange } from './formFieldChanges.ts';
import { FormFieldGroupForm } from './FormFieldGroupForm.tsx';
import { newCustomTabKey } from './formFieldSchema.ts';
import type { FormFields } from './useFields.ts';
import { useEditFormField } from './useFormFieldMutations.ts';

export const AddFormFieldTab = ({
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

  const toggle = (next: boolean) => {
    if (next && (fields.form.customTabs ?? []).length >= CUSTOM_TAB_LIMIT) {
      toast({
        title: t('settings.forms.customTabLimit', 'A form can have at most {{limit}} added tabs', {
          limit: CUSTOM_TAB_LIMIT,
        }),
        variant: 'warning',
      });

      return;
    }

    setOpen(next);
  };

  if (!fields.editable) return null;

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
        {t('settings.forms.addTab', 'Add tab')}
      </Sheet.Trigger>
      <Sheet.View>
        {open && (
          <FormFieldGroupForm
            mode={{ custom: { isEdit: false, tabs: [] } }}
            title={t('settings.forms.addTab', 'Add tab')}
            description={labels[type]}
            defaultValues={{ mn: '', en: '', tab: '' }}
            loading={isPending}
            onSubmit={({ mn, en }) =>
              mutate(
                customTabChange({
                  key: newCustomTabKey(fields.form),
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
