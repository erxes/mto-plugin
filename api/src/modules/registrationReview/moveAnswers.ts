import type { DataExtensionField } from '@erxes/core-contract';
import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { core, PERMISSIONS } from '#/core.ts';
import { withOrg } from '#/db/client.ts';
import { websiteRegistrations } from '#/db/schema.ts';
import type { FieldValues } from '#/db/table.ts';
import { MEMBERSHIP_TYPES, type MembershipTypeId, registrationFieldsType } from '#/fields.ts';
import { logger } from '#/logger.ts';
import { registrationFileValues } from '#/modules/registration/files.ts';
import { callsCore } from '#/orpc.ts';
import { checkProperties } from './properties.ts';
import { optionValue } from './questions.ts';

type Value = FieldValues[string];

const textArray = (values: string[]) =>
  sql`array[${sql.join(
    values.map((value) => sql`${value}`),
    sql`, `,
  )}]::text[]`;

const texts = (value: unknown) =>
  (Array.isArray(value) ? value : [value]).flatMap((item: unknown) =>
    typeof item === 'string' && item.trim() ? [item.trim()] : [],
  );

const choices = (field: DataExtensionField, value: unknown) => {
  const allowed = new Set(field.options.map((option) => option.value));
  const picked = texts(value).map(optionValue);

  return picked.length && picked.every((choice) => allowed.has(choice)) ? picked : null;
};

const converted = (field: DataExtensionField, value: unknown): Value | null => {
  switch (field.type) {
    case 'text':
    case 'longText':
      return typeof value === 'number' ? String(value) : (texts(value)[0] ?? null);
    case 'date':
      return /^\d{4}-\d{2}-\d{2}/.exec(texts(value)[0] ?? '')?.[0] ?? null;
    case 'boolean':
      return typeof value === 'boolean'
        ? value
        : ({ true: true, false: false }[String(value)] ?? null);
    case 'select':
      return choices(field, value)?.[0] ?? null;
    case 'multiSelect':
      return choices(field, value);
    case 'files':
      return texts(value).length ? texts(value) : null;
    default:
      return null;
  }
};

type Row = {
  id: string;
  answers: Record<string, unknown> | null;
  customFields: FieldValues;
  fileIds: string[];
};

const total = (counts: { moved: number; kept: number }[]) => ({
  moved: counts.reduce((sum, count) => sum + count.moved, 0),
  kept: counts.reduce((sum, count) => sum + count.kept, 0),
});

const moveRow = async (
  orgId: string,
  membershipTypeId: MembershipTypeId,
  byKey: Map<string, DataExtensionField>,
  row: Row,
) => {
  const patch: FieldValues = {};
  const done: string[] = [];
  let kept = 0;

  for (const [key, value] of Object.entries(row.answers ?? {})) {
    const field = byKey.get(key);

    if (!field) continue;

    const next = converted(field, value);

    if (field.id in row.customFields) {
      done.push(key);
    } else if (next === null) {
      kept += 1;
    } else {
      patch[field.id] = next;
      done.push(key);
    }
  }

  if (!done.length) return { moved: 0, kept };

  try {
    const values = await checkProperties(orgId, {
      membershipTypeId,
      current: row.customFields,
      patch: await registrationFileValues(orgId, patch, row.fileIds),
    });

    const patched = Object.fromEntries(Object.entries(values).filter(([id]) => id in patch));

    await withOrg(orgId, (tx) =>
      tx
        .update(websiteRegistrations)
        .set({
          customFields: sql`${websiteRegistrations.customFields} || ${JSON.stringify(patched)}::jsonb`,
          answers: sql`${websiteRegistrations.answers} - ${textArray(done)}`,
        })
        .where(eq(websiteRegistrations.id, row.id)),
    );

    return { moved: done.length, kept };
  } catch (error) {
    logger.warn({ err: error, orgId, registrationId: row.id }, 'answers not moved to Data model');

    return { moved: 0, kept: kept + done.length };
  }
};

const moveType = async (orgId: string, membershipTypeId: MembershipTypeId) => {
  const { data: fields } = await core
    .forOrg(orgId)
    .dataFields.list({ recordType: registrationFieldsType(membershipTypeId) });

  const byKey = new Map(fields.map((field) => [field.key, field]));
  const keys = [...byKey.keys()];

  if (!keys.length) return { moved: 0, kept: 0 };

  const rows = await withOrg(orgId, (tx) =>
    tx
      .select({
        id: websiteRegistrations.id,
        answers: websiteRegistrations.answers,
        customFields: websiteRegistrations.customFields,
        fileIds: websiteRegistrations.fileIds,
      })
      .from(websiteRegistrations)
      .where(
        and(
          eq(websiteRegistrations.membershipTypeId, membershipTypeId),
          sql`${websiteRegistrations.answers} ?| ${textArray(keys)}`,
        ),
      ),
  );

  return total(await Promise.all(rows.map((row) => moveRow(orgId, membershipTypeId, byKey, row))));
};

const moveAnswersToFields = callsCore(PERMISSIONS.settings.manage)
  .route({
    method: 'POST',
    summary: "Move applications' answers to the Data model questions with the same key",
  })
  .input(z.object({}))
  .output(z.object({ moved: z.number(), kept: z.number() }))
  .handler(async ({ context: { member } }) =>
    total(
      await Promise.all(
        MEMBERSHIP_TYPES.map((membershipTypeId) => moveType(member.orgId, membershipTypeId)),
      ),
    ),
  );

export const registrationReviewMoveAnswers = { moveAnswersToFields };
