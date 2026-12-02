import { Sheet } from 'erxes-ui';
import { useAtom } from 'jotai';
import { useTranslation } from 'react-i18next';
import type { RegistrationMembershipTypeId } from '@/contacts/useContacts.ts';
import { customTabChange, tabChange } from './formFieldChanges.ts';
import { FormFieldGroupForm, type FormFieldGroupValues } from './FormFieldGroupForm.tsx';
import { activeFormFieldTabState } from './states.ts';
import { builtInTabTitles, type FormFields } from './useFields.ts';
import { useEditFormField } from './useFormFieldMutations.ts';

type FormTab = FormFields['tabs'][number];

type EditProps = {
  type: RegistrationMembershipTypeId;
  tab: FormTab;
  fields: FormFields;
  loading: boolean;
  onSave: (values: FormFieldGroupValues) => void;
  onCancel: () => void;
};

const FormFieldTabEdit = ({ type, tab, fields, loading, onSave, onCancel }: EditProps) => {
  const { t } = useTranslation('mto');
  const custom = fields.form.customTabs?.find(({ key }) => key === tab.key);
  const label = custom?.label ?? fields.form.tabs?.[tab.key]?.label;

  const general = {
    mn: t('application.general', 'General', { lng: 'mn' }),
    en: t('application.general', 'General', { lng: 'en' }),
  };

  return (
    <FormFieldGroupForm
      mode={
        custom
          ? { custom: { isEdit: true, tabs: [] } }
          : { builtIn: { labels: builtInTabTitles(type, tab.key, general) } }
      }
      title={t('settings.forms.editTab', 'Edit tab')}
      description={tab.title}
      defaultValues={{ mn: label?.mn ?? '', en: label?.en ?? '', tab: tab.key }}
      loading={loading}
      onSubmit={onSave}
      onCancel={onCancel}
    />
  );
};

export const FormFieldTabEditSheet = ({
  type,
  fields,
}: {
  type: RegistrationMembershipTypeId;
  fields: FormFields;
}) => {
  const [active, setActive] = useAtom(activeFormFieldTabState);
  const { mutate, isPending } = useEditFormField(type);
  const close = () => setActive(null);
  const tab = fields.editable ? fields.tabs.find(({ key }) => key === active) : undefined;

  const save = ({ mn, en }: FormFieldGroupValues) => {
    if (!tab) return;

    const label = { mn: mn.trim(), en: en.trim() };

    mutate(tab.custom ? customTabChange({ key: tab.key, label }) : tabChange(tab.key, label), {
      onSuccess: close,
    });
  };

  return (
    <Sheet
      open={!!tab}
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Sheet.View>
        {tab && (
          <FormFieldTabEdit
            key={tab.key}
            type={type}
            tab={tab}
            fields={fields}
            loading={isPending}
            onSave={save}
            onCancel={close}
          />
        )}
      </Sheet.View>
    </Sheet>
  );
};
