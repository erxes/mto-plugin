import catalogue from './catalogue.json' with { type: 'json' };

export type Answers = Record<string, unknown>;

export type EditAnswers = (update: (answers: Answers) => Answers) => void;

type Condition = { key: string; value: boolean | string };

export type Option = {
  label: string;
  value: string;
  fee?: { key: string; defaultAmount: number };
};

export interface Field {
  key: string;
  kind: string;
  label: string;
  required: boolean;
  acknowledgment?: boolean | null;
  options?: Option[] | null;
  location?: string;
  locationPrefix?: string;
  readOnly?: boolean;
  legacyKey?: string;
  radio?: boolean;
  showWhen?: Condition & { also?: Condition };
  hideWhen?: Condition;
  other?: boolean;
  otherOf?: string;
  /** The form no longer asks this; stored answers stay and staff can show it again. */
  hidden?: boolean;
}

export interface Section {
  key: string;
  title: string;
  repeat?: boolean;
  fields: Field[];
}

interface Definition {
  membershipTypeId: string;
  sections: Section[];
}

const definitions: Definition[] = catalogue.forms;
const districts: Record<string, string[]> = catalogue.districts;
const places = [catalogue.capital, ...catalogue.aimags];

export const formForMembership = (type: string) =>
  definitions.find(({ membershipTypeId }) => membershipTypeId === type);

const isOtherOption = ({ value, label }: Option) =>
  value === 'Бусад' || value === 'other' || /^(бусад|other)/i.test(label.trim());

export const otherAnswerKey = (key: string) => `${key}Other`;

export const withOtherAnswers = (fields: Field[], words: { option: string; answer: string }) =>
  fields.flatMap((field): Field[] => {
    const key = otherAnswerKey(field.key);

    if (!field.other || !field.options || fields.some((item) => item.key === key)) return [field];

    const own = field.options.find(isOtherOption);
    const option = own ?? { value: 'Бусад', label: words.option };

    return [
      own ? field : { ...field, options: [...field.options, option] },
      {
        key,
        kind: 'text',
        label: words.answer,
        required: true,
        showWhen: { key: field.key, value: option.value },
        otherOf: field.key,
      },
    ];
  });

export const answerText = (value: unknown) => (typeof value === 'string' ? value : '');

export const answerList = (value: unknown) =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

export const answerRecord = (value: unknown): Answers => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};

  return Object.fromEntries(Object.entries(value));
};

export const answerRows = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

export const answerFor = (answers: Answers, field: Field) => {
  if (Object.hasOwn(answers, field.key)) return answers[field.key];

  return field.legacyKey ? answers[field.legacyKey] : undefined;
};

const matches = (answers: Answers, { key, value }: Condition) => {
  const answer = answers[key];

  return Array.isArray(answer) ? answer.includes(value) : answer === value;
};

export const fieldShown = (field: Field, answers: Answers) =>
  !(field.hideWhen && matches(answers, field.hideWhen)) &&
  (!field.showWhen ||
    (matches(answers, field.showWhen) &&
      (!field.showWhen.also || matches(answers, field.showWhen.also))));

export const sectionShown = (section: Section, answers: Answers) =>
  section.repeat === true || section.fields.some((field) => fieldShown(field, answers));

export const isAttachment = ({ kind }: Field) => kind === 'file' || kind === 'file_list';

const missingValue = (field: Field, value: unknown) => {
  if (field.acknowledgment) return value !== true;

  if (typeof value === 'string') return value.trim() === '';

  if (Array.isArray(value)) return value.length === 0;

  return value === null || value === undefined;
};

const invalidContact = (key: string, value: string) => {
  if (/phone/i.test(key) && !/^\d{8}$/.test(value)) return 'phone';

  if (/email/i.test(key) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return 'email';

  if (!/website/i.test(key)) return undefined;

  const url = URL.parse(/^https?:\/\//i.test(value) ? value : `https://${value}`);

  return url && !url.username && !url.password && /\.[a-z][a-z0-9-]+$/i.test(url.hostname)
    ? undefined
    : 'website';
};

export const fieldIssue = (field: Field, answers: Answers, previous?: Answers) => {
  if (field.readOnly || !fieldShown(field, answers)) return undefined;

  const value = answerFor(answers, field);

  if (previous && value === answerFor(previous, field) && fieldShown(field, previous))
    return undefined;

  if (missingValue(field, value)) return field.required ? 'required' : undefined;

  return typeof value === 'string' && field.kind === 'text'
    ? invalidContact(field.key, value)
    : undefined;
};

export const previousRow = (rows: unknown[], index: number) =>
  index < rows.length ? answerRecord(rows[index]) : undefined;

export const sectionInvalid = (sections: Section[], answers: Answers, previous?: Answers) =>
  sections.some((section) => {
    if (!section.repeat)
      return section.fields.some((field) => fieldIssue(field, answers, previous));

    const baseline = answerRows(previous?.[section.key]);

    return answerRows(answers[section.key]).some((item, index) => {
      const row = answerRecord(item);

      return section.fields.some((field) => fieldIssue(field, row, previousRow(baseline, index)));
    });
  });

const locationKey = (prefix: string | undefined, part: 'City' | 'District' | 'Khoroo') =>
  prefix ? `${prefix}${part}` : part.toLowerCase();

export const fieldOptions = (field: Field, answers: Answers): Option[] => {
  if (!field.location) return field.options ?? [];

  const city = answerText(answers[locationKey(field.locationPrefix, 'City')]);
  const district = answerText(answers[locationKey(field.locationPrefix, 'District')]);

  if (field.location === 'cityOrAimag') return places.map((name) => ({ value: name, label: name }));

  if (field.location === 'district')
    return (districts[city] ?? []).map((name) => ({ value: name, label: name }));

  if (!districts[city]?.includes(district)) return [];

  const capital = city === catalogue.capital;

  return Array.from({ length: capital ? 50 : 30 }, (_, index) => ({
    value: String(index + 1),
    label: `${index + 1}-р ${capital ? 'хороо' : 'баг'}`,
  }));
};

export const withAnswer = (answers: Answers, field: Field, value: unknown) => {
  const next = { ...answers, [field.key]: value };
  const prefix = field.locationPrefix;

  if (field.location === 'cityOrAimag') delete next[locationKey(prefix, 'District')];

  if (field.location === 'cityOrAimag' || field.location === 'district')
    delete next[locationKey(prefix, 'Khoroo')];

  return next;
};
