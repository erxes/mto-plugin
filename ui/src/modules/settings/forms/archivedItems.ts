import type { RegistrationSection } from '@/registrationReview/forms/sections.ts';
import type { RegistrationForm } from '@/registrationReview/forms/useRegistrationForms.ts';

export type ArchivedFormItem = {
  key: string;
  kind: 'tab' | 'group' | 'field';
  label: string;
  archivedAt: string;
  count: number;
  builtIn: boolean;
};

const labelIn = (label: { mn: string; en: string }, language: string) =>
  (language.startsWith('mn') ? label.mn : label.en) || label.mn;

const builtInArchived = (
  record: Record<string, string> | undefined,
  kind: 'tab' | 'group',
  titles: { key: string; title: string }[],
): ArchivedFormItem[] =>
  Object.entries(record ?? {}).map(([key, archivedAt]) => ({
    key,
    kind,
    label: titles.find((item) => item.key === key)?.title ?? key,
    archivedAt,
    count: 0,
    builtIn: true,
  }));

export const archivedItems = (
  form: RegistrationForm,
  language: string,
  base: RegistrationSection[],
): ArchivedFormItem[] => {
  const groups = (form.customGroups ?? []).flatMap(({ key, label, archivedAt }) =>
    archivedAt ? [{ key, archivedAt, label: labelIn(label, language) }] : [],
  );

  return [
    ...builtInArchived(form.archivedTabs, 'tab', base),
    ...(form.customTabs ?? []).flatMap(({ key, label, archivedAt }) =>
      archivedAt
        ? [
            {
              key,
              kind: 'tab' as const,
              label: labelIn(label, language),
              archivedAt,
              count: (form.customGroups ?? []).filter((group) => group.tab === key).length,
              builtIn: false,
            },
          ]
        : [],
    ),
    ...builtInArchived(
      form.archivedGroups,
      'group',
      base.flatMap((tab) => tab.groups),
    ),
    ...groups.map((group) => ({
      ...group,
      kind: 'group' as const,
      count: form.custom.filter((field) => field.group === group.key).length,
      builtIn: false,
    })),
    ...form.custom.flatMap(({ key, label, archivedAt, group }) =>
      archivedAt && !groups.some((item) => item.key === group)
        ? [
            {
              key,
              kind: 'field' as const,
              label: labelIn(label, language),
              archivedAt,
              count: 0,
              builtIn: false,
            },
          ]
        : [],
    ),
  ];
};
