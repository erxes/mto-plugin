import { IconPlus } from '@tabler/icons-react';
import { Button, Sheet, toast } from 'erxes-ui';
import { useAtom, useSetAtom } from 'jotai';
import { useTranslation } from 'react-i18next';
import {
  type RegistrationMembershipTypeId,
  useRegistrationTypeLabels,
} from '@/contacts/useContacts.ts';
import { CUSTOM_LIMIT } from './constants.ts';
import { customChange } from './formFieldChanges.ts';
import { FormFieldForm } from './FormFieldForm.tsx';
import { customFieldOf, EMPTY_VALUES, newCustomKey } from './formFieldSchema.ts';
import { addFormFieldState } from './states.ts';
import { editableGroups, type FormFields, useLogicCandidates } from './useFields.ts';
import { useEditFormField } from './useFormFieldMutations.ts';

export const useOpenAddFormField = (full: boolean) => {
  const { t } = useTranslation('mto');
  const setAdding = useSetAtom(addFormFieldState);

  return (group: string) => {
    if (full) {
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

    setAdding({ group });
  };
};

export const AddFormField = ({
  type,
  fields,
}: {
  type: RegistrationMembershipTypeId;
  fields: FormFields;
}) => {
  const { t } = useTranslation('mto');
  const labels = useRegistrationTypeLabels();
  const [adding, setAdding] = useAtom(addFormFieldState);
  const open = useOpenAddFormField(fields.full);
  const candidates = useLogicCandidates(fields);
  const { mutate, isPending } = useEditFormField(type);
  const close = () => setAdding(null);

  return (
    <Sheet
      open={adding !== null}
      onOpenChange={(next, details) => {
        if (details.reason === 'escape-key') details.cancel();
        else if (next) open('');
        else close();
      }}
    >
      <Sheet.Trigger render={<Button />}>
        <IconPlus />
        {t('settings.forms.addQuestion', 'Add question')}
      </Sheet.Trigger>
      <Sheet.View size="lg">
        {adding && (
          <FormFieldForm
            mode={{
              custom: { isEdit: false, groups: editableGroups(fields), candidates, held: [] },
            }}
            description={labels[type]}
            defaultValues={{ ...EMPTY_VALUES, group: adding.group }}
            loading={isPending}
            onSubmit={(values) =>
              mutate(customChange(customFieldOf(values, newCustomKey(fields.form), candidates)), {
                onSuccess: close,
              })
            }
            onCancel={close}
          />
        )}
      </Sheet.View>
    </Sheet>
  );
};
