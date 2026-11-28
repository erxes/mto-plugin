import { IconPlus } from '@tabler/icons-react';
import { Button, Sheet, toast } from 'erxes-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  type RegistrationMembershipTypeId,
  useRegistrationTypeLabels,
} from '@/contacts/useContacts.ts';
import { CUSTOM_LIMIT } from './constants.ts';
import { customChange } from './formFieldChanges.ts';
import { FormFieldForm } from './FormFieldForm.tsx';
import { customFieldOf, EMPTY_VALUES, newCustomKey } from './formFieldSchema.ts';
import { editableGroups, type FormFields, useLogicCandidates } from './useFields.ts';
import { useEditFormField } from './useFormFieldMutations.ts';

export const AddFormField = ({
  type,
  fields,
}: {
  type: RegistrationMembershipTypeId;
  fields: FormFields;
}) => {
  const { t } = useTranslation('mto');
  const labels = useRegistrationTypeLabels();
  const [open, setOpen] = useState(false);
  const candidates = useLogicCandidates(fields);
  const { mutate, isPending } = useEditFormField(type);

  const toggle = (next: boolean) => {
    if (next && fields.form.custom.length >= CUSTOM_LIMIT) {
      toast({
        title: t(
          'settings.forms.customLimit',
          'A form can have at most {{limit}} added questions',
          { limit: CUSTOM_LIMIT },
        ),
        variant: 'warning',
      });

      return;
    }

    setOpen(next);
  };

  return (
    <Sheet
      open={open}
      onOpenChange={(next, details) => {
        if (details.reason === 'escape-key') details.cancel();
        else toggle(next);
      }}
    >
      <Sheet.Trigger render={<Button />}>
        <IconPlus />
        {t('settings.forms.addQuestion', 'Add question')}
      </Sheet.Trigger>
      <Sheet.View size="lg">
        {open && (
          <FormFieldForm
            mode={{
              custom: { isEdit: false, groups: editableGroups(fields), candidates, held: [] },
            }}
            description={labels[type]}
            defaultValues={EMPTY_VALUES}
            loading={isPending}
            onSubmit={(values) =>
              mutate(customChange(customFieldOf(values, newCustomKey(fields.form), candidates)), {
                onSuccess: () => setOpen(false),
              })
            }
            onCancel={() => setOpen(false)}
          />
        )}
      </Sheet.View>
    </Sheet>
  );
};
