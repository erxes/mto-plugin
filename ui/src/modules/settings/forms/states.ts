import { atom } from 'jotai';

export const activeFormFieldState = atom<string | null>(null);

export const activeLayoutGroupState = atom<string | null>(null);

export const activeFormFieldGroupState = atom<string | null>(null);

export const addFormFieldState = atom<{ group: string } | null>(null);

export const selectedFieldIdsState = atom<Record<string, boolean>>({});

export type ArchiveTarget = (
  | { kind: 'fields'; keys: string[] }
  | { kind: 'group'; key: string }
) & {
  label: string;
  archived?: boolean;
};

export const archiveTargetState = atom<ArchiveTarget | null>(null);
