import {
  IconCategory,
  IconLetterCase,
  IconMail,
  IconPhone,
  IconShieldCheck,
  IconUser,
  IconUserStar,
  IconWorld,
} from '@tabler/icons-react';
import { Input, PanelField, PanelFormRow, Select, textOf } from 'erxes-ui';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { BranchEligibilityField, BranchKindView } from './BranchReadOnlyFields.tsx';
import { branchProfileOf } from './branchWebsiteProfile.ts';
import { type Branch, BRANCH_CATEGORIES, BRANCH_RIGHTS, useBranchLabels } from './useBranches.ts';

export const KindRows = ({ branch }: { branch?: Branch }) => {
  const { t } = useTranslation('mto');
  const labels = useBranchLabels();
  const id = useId();

  return (
    <>
      <PanelFormRow
        label={t('category', 'Category')}
        icon={IconCategory}
        htmlFor={`${id}-category`}
        required
      >
        <Select name="category" defaultValue={branch?.category ?? 'market'}>
          <Select.Trigger id={`${id}-category`} variant="bordered">
            <Select.Value />
          </Select.Trigger>
          <Select.Content>
            {BRANCH_CATEGORIES.map((value) => (
              <Select.Item key={value} value={value}>
                {labels.category[value]}
              </Select.Item>
            ))}
          </Select.Content>
        </Select>
      </PanelFormRow>
      <PanelFormRow
        label={t('rights', 'Rights')}
        icon={IconShieldCheck}
        htmlFor={`${id}-rights`}
        required
      >
        <Select name="rights" defaultValue={branch?.rights ?? 'full'}>
          <Select.Trigger id={`${id}-rights`} variant="bordered">
            <Select.Value />
          </Select.Trigger>
          <Select.Content>
            {BRANCH_RIGHTS.map((value) => (
              <Select.Item key={value} value={value}>
                {labels.rights[value]}
              </Select.Item>
            ))}
          </Select.Content>
        </Select>
      </PanelFormRow>
    </>
  );
};

export const ContactRows = ({ branch, readOnly }: { branch?: Branch; readOnly?: boolean }) => {
  const { t } = useTranslation('mto');
  const id = useId();

  const fields = [
    { name: 'leaderName', label: t('leader', 'Leader'), icon: IconUserStar },
    { name: 'leaderPhone', label: t('leader-phone', 'Leader phone'), icon: IconPhone, type: 'tel' },
    { name: 'contactName', label: t('contact-person', 'Contact person'), icon: IconUser },
    {
      name: 'contactPhone',
      label: t('contact-phone', 'Contact phone'),
      icon: IconPhone,
      type: 'tel',
    },
    { name: 'email', label: t('email', 'Email'), icon: IconMail, type: 'email' },
    { name: 'website', label: t('website', 'Website'), icon: IconWorld },
  ] as const;

  return fields.map((field) =>
    readOnly ? (
      <PanelField key={field.name} label={field.label} icon={field.icon}>
        {branch?.[field.name]}
      </PanelField>
    ) : (
      <PanelFormRow
        key={field.name}
        label={field.label}
        icon={field.icon}
        htmlFor={`${id}-${field.name}`}
      >
        <Input
          id={`${id}-${field.name}`}
          name={field.name}
          type={'type' in field ? field.type : 'text'}
          maxLength={field.name === 'email' ? 254 : 200}
          defaultValue={branch?.[field.name]}
          variant="bordered"
          text="sm"
        />
      </PanelFormRow>
    ),
  );
};

/** What a branch manager may change on their own branch: its contacts and website profile. */
export const ownFieldsOf = (form: FormData, branch?: Branch) => ({
  email: textOf(form.get('email')).trim(),
  leaderName: textOf(form.get('leaderName')).trim(),
  leaderPhone: textOf(form.get('leaderPhone')).trim(),
  contactName: textOf(form.get('contactName')).trim(),
  contactPhone: textOf(form.get('contactPhone')).trim(),
  website: textOf(form.get('website')).trim(),
  websiteProfile: branchProfileOf(form, branch?.websiteProfile),
});

export const fieldsOf = (form: FormData, branch?: Branch) => ({
  name: textOf(form.get('name')).trim(),
  category: BRANCH_CATEGORIES.find((value) => value === form.get('category')) ?? 'market',
  rights: BRANCH_RIGHTS.find((value) => value === form.get('rights')) ?? 'full',
  ...ownFieldsOf(form, branch),
});

export const BranchNameRow = ({
  value,
  takenName,
}: {
  value?: string;
  takenName: string | null;
}) => {
  const { t } = useTranslation('mto');
  const id = useId();

  return (
    <PanelFormRow
      label={t('name', 'Name')}
      icon={IconLetterCase}
      htmlFor={id}
      required
      error={
        takenName === null
          ? undefined
          : t('branch-name-taken', 'Another branch is already called {{name}}.', {
              name: takenName,
            })
      }
    >
      <Input
        id={id}
        name="name"
        required
        maxLength={200}
        pattern=".*\S.*"
        defaultValue={value}
        placeholder={t('name', 'Name')}
        aria-invalid={takenName !== null}
        variant="bordered"
        text="sm"
      />
    </PanelFormRow>
  );
};

/** A branch manager's own branch: its name, kind and eligibility read-only, its contacts editable. */
export const BranchOwnRows = ({ branch }: { branch: Branch }) => (
  <>
    <BranchKindView branch={branch} />
    <ContactRows branch={branch} />
    <BranchEligibilityField branch={branch} />
  </>
);
