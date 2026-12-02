import type { FormChange } from './formFieldChanges.ts';
import type { FormFieldRow } from './useFields.ts';

type Step = -1 | 1;

type Movable = Pick<FormFieldRow, 'group' | 'key' | 'siblings'>;

export const canMove = ({ key, siblings }: Movable, step: Step) => {
  const from = siblings.indexOf(key);

  return from >= 0 && siblings[from + step] !== undefined;
};

export const orderChange =
  (group: string, keys: string[]): FormChange =>
  (form) => ({ ...form, order: { ...form.order, [group]: keys } });

export const groupOrderChange =
  (tab: string, keys: string[]): FormChange =>
  (form) => ({ ...form, groupOrder: { ...form.groupOrder, [tab]: keys } });

export const tabOrderChange =
  (keys: string[]): FormChange =>
  (form) => ({ ...form, tabOrder: keys });

export const moveChange = ({ group, key, siblings }: Movable, step: Step): FormChange => {
  const from = siblings.indexOf(key);
  const neighbour = siblings[from + step];

  return from < 0 || neighbour === undefined
    ? (form) => form
    : orderChange(group, siblings.with(from, neighbour).with(from + step, key));
};
