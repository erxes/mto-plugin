import {
  listFilterQuery,
  type TConditionGroup,
  type TConditionRule,
  useListFilterParams,
} from 'erxes-ui';
import { useSearchParams } from 'react-router-dom';
import {
  REGISTRATION_MEMBERSHIP_TYPE_IDS,
  type RegistrationMembershipTypeId,
} from '@/contacts/useContacts.ts';

export const REGISTRATION_QUEUES = '/mto/registrations';

const typeIds = Object.values(REGISTRATION_MEMBERSHIP_TYPE_IDS).flat();
const staffStatuses = ['active', 'expired', 'materials_ended', 'pending', 'suspended'] as const;
const membershipType = (value: unknown) => typeIds.find((id) => id === value);
const advanced = listFilterQuery.advanced;

const parseFilter = (value: string | null) => (value ? advanced.parse(value) : null);

const typeRuleValue = (rule: TConditionRule | TConditionGroup) =>
  'path' in rule && rule.path === 'subject.membershipTypeId' && rule.op === 'eq'
    ? membershipType(rule.value)
    : undefined;

const typeIn = (group: TConditionGroup | null) => {
  if (group?.match !== 'all') return undefined;

  return group.rules.map(typeRuleValue).find((value) => value !== undefined);
};

const advancedIn = (parameters: URLSearchParams) =>
  parseFilter(parameters.get('advanced') ?? parameters.get('filter'));

export const registrationQueueType = (parameters: URLSearchParams) =>
  membershipType(parameters.get('membershipTypeId')) ?? typeIn(advancedIn(parameters));

export const useRegistrationQueueFilters = () => {
  const [parameters] = useSearchParams();
  const filters = useListFilterParams();

  return {
    ...filters,
    membershipTypeId: registrationQueueType(parameters),
    staffStatus: staffStatuses.find((status) => status === parameters.get('status')),
  };
};

export const registrationQueuePath = (
  type: RegistrationMembershipTypeId,
  status?: (typeof staffStatuses)[number],
  archived = false,
) => {
  const query = new URLSearchParams({ membershipTypeId: type });

  if (status) query.set('status', status);

  const path = archived ? `${REGISTRATION_QUEUES}/archived` : REGISTRATION_QUEUES;

  return `${path}?${query}`;
};

export const registrationStagePath = (
  type: RegistrationMembershipTypeId,
  stage: 'admin_pending' | 'ceo_pending',
) => {
  const query = new URLSearchParams({ membershipTypeId: type, status: 'pending' });

  query.set(
    'advanced',
    advanced.serialize({
      match: 'all',
      rules: [{ path: 'subject.status', op: 'eq', value: stage }],
    }),
  );

  return `${REGISTRATION_QUEUES}?${query}`;
};

const legacyTextFields = [
  ['name', 'subject.displayName', 'contains'],
  ['registrationNumber', 'subject.registrationNumber', 'contains'],
  ['email', 'subject.email', 'contains'],
  ['activityCategory', 'subject.activityCategory', 'eq'],
] as const;

const legacyDateFields = [
  ['createdAtFrom', 'gte'],
  ['createdAtTo', 'lte'],
] as const;

const legacyRules = (parameters: URLSearchParams): TConditionRule[] => {
  const rules: TConditionRule[] = [];
  const stage = parameters.get('approvalStage');

  if (stage === 'admin' || stage === 'ceo')
    rules.push({ path: 'subject.status', op: 'eq', value: `${stage}_pending` });

  for (const [name, path, op] of legacyTextFields) {
    const value = parameters.get(name)?.trim();

    if (value) rules.push({ path, op, value });
  }

  for (const [name, op] of legacyDateFields) {
    const value = parameters.get(name);

    if (!value) continue;

    const date = new Date(value);

    if (!Number.isNaN(date.getTime()))
      rules.push({ path: 'subject.createdAt', op, value: date.toISOString().slice(0, 10) });
  }

  return rules;
};

export const canonicalRegistrationQueue = (parameters: URLSearchParams, archived: boolean) => {
  const query = new URLSearchParams(parameters);
  const current = advancedIn(parameters);
  const extra = legacyRules(parameters);
  const type = registrationQueueType(parameters);
  const oldArchived = query.get('archived') === 'true';

  if (type) query.set('membershipTypeId', type);
  else query.delete('membershipTypeId');

  for (const key of [
    'approvalStage',
    'filter',
    'archived',
    ...legacyTextFields.map(([name]) => name),
    ...legacyDateFields.map(([name]) => name),
  ]) {
    query.delete(key);
  }

  const rest =
    current?.match === 'all'
      ? current.rules.filter((rule) => !type || typeRuleValue(rule) !== type)
      : current?.rules;

  const filter: TConditionGroup | null = extra.length
    ? {
        match: 'all',
        rules: [
          ...(current?.match === 'any' && current.rules.length ? [current] : (rest ?? [])),
          ...extra,
        ],
      }
    : current && rest
      ? { match: current.match, rules: rest }
      : null;

  if (filter?.rules.length) query.set('advanced', advanced.serialize(filter));
  else query.delete('advanced');

  if (!oldArchived && query.toString() === parameters.toString()) return undefined;

  const path = archived || oldArchived ? `${REGISTRATION_QUEUES}/archived` : REGISTRATION_QUEUES;

  return query.size ? `${path}?${query}` : path;
};
