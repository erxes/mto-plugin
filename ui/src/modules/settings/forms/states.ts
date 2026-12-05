import { atom } from 'jotai';
import type { FormFieldRow } from './useFields.ts';

export const activeFormFieldState = atom<string | null>(null);

export const activeLayoutGroupState = atom<string | null>(null);

export const activeFormFieldGroupState = atom<string | null>(null);

export const activeFormFieldTabState = atom<string | null>(null);

export const addFormFieldState = atom<{ group: string } | null>(null);

export const selectedFieldIdsState = atom<Record<string, boolean>>({});

export type ArchiveTarget = (
  | {
      kind: 'fields';
      keys: string[];
      rows?: Pick<FormFieldRow, 'changeKey' | 'builtInRequired' | 'builtInHidden'>[];
    }
  | { kind: 'group'; key: string }
  | { kind: 'tab'; key: string }
) & {
  label: string;
  archived?: boolean;
  builtIn?: boolean;
  closed?: boolean;
};

export const archiveTargetState = atom<ArchiveTarget | null>(null);
