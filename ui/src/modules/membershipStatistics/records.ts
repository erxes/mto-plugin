import type { Client } from '@mto/api';

type ClientProcedures = Client['membershipStatistics'];

export type MembershipStatistic = Awaited<ReturnType<ClientProcedures['summary']>>;

export type MembershipBranchStatistic = Awaited<ReturnType<ClientProcedures['branchSummary']>>;

type MembershipMonth = MembershipStatistic['months'][number];

export const STATISTIC_PATH = '/mto/membership-statistics';

export const sumOf = (months: MembershipMonth[], key: Exclude<keyof MembershipMonth, 'month'>) =>
  months.reduce((total, month) => total + month[key], 0);

export type MembershipReport = Awaited<ReturnType<ClientProcedures['report']>>;

export type StatisticCount = Parameters<ClientProcedures['registrations']>[0]['count'];
