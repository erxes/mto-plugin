import type { RegistrationForm } from '@/registrationReview/forms/useRegistrationForms.ts';
import { type CustomField, hasOptions, kindOf, YES_NO_OPTIONS } from './fieldTypes.ts';
import { customChange, type FormChange, removedChange } from './formFieldChanges.ts';
import {
  customFieldOf,
  type FormFieldFollowUp,
  type FormFieldValues,
  type LogicCandidate,
  newCustomKey,
  optionValue,
} from './formFieldSchema.ts';

const childrenOf = (form: RegistrationForm, key: string) =>
  form.custom.filter(({ showWhen }) => showWhen?.key === key);

export const branchKeys = (form: RegistrationForm, key: string): string[] => {
  const parent = form.custom.find((field) => field.key === key);

  if (!parent?.branching) return [key];

  return [key, ...childrenOf(form, key).flatMap((child) => branchKeys(form, child.key))];
};

const followUpField = (
  follow: FormFieldFollowUp,
  key: string,
  previous: CustomField | undefined,
  showWhen: { key: string; value: string },
  group: string,
): CustomField => {
  const choices = follow.options.map((option) => ({
    value: optionValue(option),
    label: { mn: option.mn.trim(), en: option.en.trim() },
  }));

  const options = follow.type === 'yes_no' ? YES_NO_OPTIONS : choices;
  const choice = follow.type === 'yes_no' || hasOptions(follow.type);

  return {
    ...previous,
    key,
    kind: kindOf(follow.type),
    label: { mn: follow.mn.trim(), en: follow.en.trim() },
    required: follow.required,
    options: choice ? (follow.type === 'branching' ? previous?.options : options) : undefined,
    other: choice ? previous?.other : undefined,
    showWhen,
    group,
  };
};

export const customFieldChange = (
  values: FormFieldValues,
  key: string,
  candidates: LogicCandidate[],
): FormChange =>
  values.type === 'branching'
    ? branchedChange(values, key, candidates)
    : customChange(customFieldOf(values, key, candidates));

const branchedChange =
  (values: FormFieldValues, key: string, candidates: LogicCandidate[]): FormChange =>
  (form) => {
    const parent = customFieldOf(values, key, candidates);

    const follows = values.options.flatMap((option) =>
      option.follow.map((follow) => ({ follow, value: optionValue(option) })),
    );

    const kept = new Set(follows.map(({ follow }) => follow.key).filter(Boolean));

    const dropped = childrenOf(form, key)
      .filter((child) => !kept.has(child.key))
      .flatMap((child) => branchKeys(form, child.key));

    return follows.reduce(
      (next, { follow, value }) => {
        const previous = next.custom.find((field) => field.key === follow.key);

        const field = followUpField(
          follow,
          previous ? follow.key : newCustomKey(next),
          previous,
          { key, value },
          parent.group,
        );

        return customChange(field)(next);
      },
      customChange(parent)(removedChange(dropped)(form)),
    );
  };
