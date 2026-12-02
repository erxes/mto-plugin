import { IconSettings } from '@tabler/icons-react';
import { AppBreadcrumb, PageHeader } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import {
  type RegistrationMembershipTypeId,
  useRegistrationTypeLabels,
} from '@/contacts/useContacts.ts';
import { FORMS_PATH, SETTINGS_PATH } from './constants.ts';
import { AddFormField } from './FormFieldAdd.tsx';
import { AddFormFieldGroup } from './FormFieldGroupAdd.tsx';
import { AddFormFieldTab } from './FormFieldTabAdd.tsx';
import { useFields } from './useFields.ts';
import { useCanManageFormFields } from './useFormFieldMutations.ts';

export const FormsHeader = ({ type }: { type: RegistrationMembershipTypeId }) => {
  const { t } = useTranslation('mto');
  const labels = useRegistrationTypeLabels();
  const manager = useCanManageFormFields();
  const fields = useFields(type);

  return (
    <PageHeader variant="wrap">
      <PageHeader.Start>
        <AppBreadcrumb
          items={[
            {
              label: t('settings.forms.settings', 'Settings'),
              to: SETTINGS_PATH,
              icon: IconSettings,
            },
            { label: t('settings.forms.title', 'Registration forms'), to: FORMS_PATH },
            { label: labels[type] },
          ]}
        />
      </PageHeader.Start>
      <PageHeader.End>
        {manager && (
          <>
            <AddFormFieldTab type={type} fields={fields} />
            <AddFormFieldGroup type={type} fields={fields} />
            <AddFormField type={type} fields={fields} />
          </>
        )}
      </PageHeader.End>
    </PageHeader>
  );
};
