import catalogue from '#/modules/registration/forms/catalogue.json' with { type: 'json' };
import { type Field, formForMembership, type Section } from '#/modules/registration/forms/model.ts';
import renewal from '#/modules/registration/forms/renewal.json' with { type: 'json' };
import { registrationSections } from '#/modules/registration/forms/sections.ts';
import type { RegistrationFormValue } from '#/modules/settings/forms.ts';
import { listRegistrationFees } from '#/modules/settings/fees.ts';
import type { mtoSettings } from '#/modules/settings/schema.ts';
import type { Language } from './memberProtocol.ts';

type Settings = Pick<
  typeof mtoSettings.$inferSelect,
  'registrationForms' | 'registrationFees'
> | null;

const BRANCH_STEP: Record<Language, string> = { mn: 'Салбар сонгох', en: 'Branch association' };

const renewalForms: { membershipTypeId: string; title: string; sections: Section[] }[] =
  renewal.forms;

export const locations = {
  capital: catalogue.capital,
  aimags: catalogue.aimags,
  districts: catalogue.districts,
};

const withFees = (fields: Field[], settings: Settings) => {
  const fees = listRegistrationFees(settings?.registrationFees ?? {});

  return fields.map((field) => ({
    ...field,
    options: field.options?.map(({ fee, ...option }) => {
      if (!fee) return option;

      const amount = fees.find(({ feeKey }) => feeKey === fee.key)?.amount ?? fee.defaultAmount;

      return { ...option, label: option.label.replace('{fee}', amount.toLocaleString('en-US')) };
    }),
  }));
};

const asked = (fields: Field[]) => fields.filter((field) => !field.readOnly && !field.hidden);

export const applicantForm = (type: string, language: Language, settings: Settings) => {
  const definition = formForMembership(type);

  if (!definition) return null;

  const changes: RegistrationFormValue | undefined = settings?.registrationForms?.[type];

  const tabs = registrationSections(
    type,
    definition.sections,
    language,
    BRANCH_STEP[language],
    changes,
  )
    .map((tab) => ({
      key: tab.key,
      title: tab.title,
      groups: tab.groups
        .map((group) => ({
          key: group.key,
          title: group.title,
          repeat: group.repeat === true,
          fields: withFees(asked(group.fields), settings),
        }))
        .filter((group) => group.repeat || group.fields.length > 0),
    }))
    .filter((tab) => tab.groups.length > 0);

  return {
    tabs: [
      ...tabs.filter(({ key }) => key !== 'general'),
      ...tabs.filter(({ key }) => key === 'general'),
    ],
  };
};

export const applicantRenewalForm = (type: string, settings: Settings) => {
  const form = renewalForms.find(({ membershipTypeId }) => membershipTypeId === type);

  if (!form) return null;

  return {
    tabs: [
      {
        key: 'renewal',
        title: form.title,
        groups: form.sections.map((section) => ({
          key: section.key,
          title: section.title,
          repeat: section.repeat === true,
          fields: withFees(asked(section.fields), settings),
        })),
      },
    ],
  };
};
