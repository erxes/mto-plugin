import { atom } from 'jotai';

export const activeFormFieldState = atom<string | null>(null);

export const activeLayoutGroupState = atom<string | null>(null);

export const activeFormFieldGroupState = atom<string | null>(null);
