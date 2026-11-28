import type { ConditionGroup, ConditionRule } from '@erxes/core-contract';
import {
  compileColumn,
  compileGroup,
  type FilterColumn,
  type FilterContext,
  type FilterFields,
  invalidFilter,
  NEGATIVE,
} from '@erxes/plugin-sdk/filter';
import { not, sql } from 'drizzle-orm';

const LINE_PATHS = new Set(['subject.email', 'subject.phone']);

const line = { type: 'text', expr: sql`line.value` } satisfies FilterColumn;

const compileLines = (field: FilterColumn, rule: ConditionRule, context: FilterContext) => {
  const positive = NEGATIVE[rule.op];

  const inner = compileColumn(
    line,
    rule.path,
    positive ? { ...rule, op: positive } : rule,
    context,
  );

  const held = sql`exists (select 1 from unnest(string_to_array(${field.expr}, chr(10))) as line(value) where ${inner})`;

  return positive ? not(held) : held;
};

export const compileRegistrationFilter = (
  fields: FilterFields,
  filter: ConditionGroup | undefined,
  context: FilterContext,
) =>
  filter &&
  compileGroup(filter, (rule) => {
    const field = fields[rule.path];

    if (!field) throw invalidFilter(`Unknown field: ${rule.path}`);

    if (rule.where) {
      throw invalidFilter(`“${field.label ?? rule.path}” has no related records to narrow`);
    }

    return LINE_PATHS.has(rule.path)
      ? compileLines(field, rule, context)
      : compileColumn(field, rule.path, rule, context);
  });
