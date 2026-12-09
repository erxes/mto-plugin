import { atom } from 'jotai';
import type { StatisticCount } from './records.ts';

export const activeStatisticCountState = atom<{ title: string; count: StatisticCount } | null>(
  null,
);
