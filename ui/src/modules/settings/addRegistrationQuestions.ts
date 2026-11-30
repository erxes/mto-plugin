import { orpc as core } from '@erxes/core-contract/client';
import type { InferClientOutputs } from '@orpc/client';
import type { Client } from '@mto/api';
import { orpc } from '~/orpc.ts';

type Plan = InferClientOutputs<Client>['registrations']['registrationQuestions'];

type Question = Plan['fields'][number];

const recordTypeOf = (membershipTypeId: string) => `mto.${membershipTypeId}`;

const addType = async (recordType: string, plan: Plan, membershipTypeId: string) => {
  const [groups, fields] = await Promise.all([
    core.dataFieldGroups.list.call({ recordType }),
    core.dataFields.list.call({ recordType }),
  ]);

  const groupIds = new Map(groups.data.map((group) => [group.code, group.id]));
  const keys = new Set(fields.data.map((field) => field.key));

  const newGroups = await Promise.all(
    plan.groups
      .filter((group) => group.membershipTypeId === membershipTypeId && !groupIds.has(group.code))
      .map((group) =>
        core.dataFieldGroups.create.call({ recordType, code: group.code, label: group.label }),
      ),
  );

  for (const group of newGroups) groupIds.set(group.code, group.id);

  const questions = plan.fields.filter(
    (field) => field.membershipTypeId === membershipTypeId && !keys.has(field.key),
  );

  const created = await Promise.all(
    questions.map((question) =>
      core.dataFields.create.call({
        recordType,
        key: question.key,
        label: question.label,
        type: question.type,
        ...(question.options.length && { options: question.options }),
        settings: { required: question.required, hidden: question.hidden },
        groupId: groupIds.get(question.groupCode),
      }),
    ),
  );

  const conditional = questions.flatMap((question: Question, index) => {
    const field = created[index];

    return field && (question.visibleWhen || question.hiddenWhen) ? [{ question, field }] : [];
  });

  await Promise.all([
    ...conditional.map(({ question, field }) =>
      core.dataFields.update.call({
        id: field.id,
        settings: {
          required: question.required,
          hidden: question.hidden,
          visibleWhen: question.visibleWhen,
          hiddenWhen: question.hiddenWhen,
        },
      }),
    ),
    newGroups.length &&
      core.dataFieldGroups.reorder.call({
        recordType,
        ids: [...groups.data.map((group) => group.id), ...newGroups.map((group) => group.id)],
      }),
    created.length &&
      core.dataFields.reorder.call({
        recordType,
        ids: [...fields.data.map((field) => field.id), ...created.map((field) => field.id)],
      }),
  ]);

  return created.length;
};

export const addRegistrationQuestions = async () => {
  const plan = await orpc.registrations.registrationQuestions.call({});
  const types = [...new Set(plan.fields.map((field) => field.membershipTypeId))];

  return Promise.all(
    types.map((membershipTypeId) =>
      addType(recordTypeOf(membershipTypeId), plan, membershipTypeId),
    ),
  ).then(async (added) => ({
    added: added.reduce((sum, count) => sum + count, 0),
    ...(await orpc.registrations.moveAnswersToFields.call({})),
  }));
};
