import { passCoreError } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { core, PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { websiteRegistrations } from '#/db/schema.ts';
import { type FieldValues, FieldValues as Values, FieldValuesPatch } from '#/db/table.ts';
import { REGISTRATION_FIELDS_TYPE } from '#/fields.ts';
import { callsCore, reads } from '#/orpc.ts';

type Patch = z.infer<typeof FieldValuesPatch>;

export const checkProperties = async (
  orgId: string,
  input: {
    membershipTypeId: string;
    current: FieldValues;
    patch: Patch;
    userId?: string;
    create?: boolean;
  },
) =>
  (
    await core
      .forOrg(orgId)
      .dataValues.check({
        recordType: REGISTRATION_FIELDS_TYPE,
        current: input.current,
        patch: input.patch,
        userId: input.userId,
        appliesTo: { membership_type: [input.membershipTypeId] },
        create: input.create,
      })
      .catch(passCoreError('fields'))
  ).values;

const fieldsOf = async (tx: Tx, id: string) => {
  const [row] = await tx
    .select({
      customFields: websiteRegistrations.customFields,
      membershipTypeId: websiteRegistrations.membershipTypeId,
    })
    .from(websiteRegistrations)
    .where(eq(websiteRegistrations.id, id));

  if (!row) throw new ORPCError('NOT_FOUND', { message: 'No such membership application' });

  return row;
};

const properties = reads(PERMISSIONS.registrations.view)
  .route({ method: 'GET' })
  .input(z.object({ id: z.string() }))
  .output(Values)
  .handler(async ({ input, context: { tx } }) => (await fieldsOf(tx, input.id)).customFields);

const setProperties = callsCore(PERMISSIONS.registrations.manage)
  .input(z.object({ id: z.string(), patch: FieldValuesPatch }))
  .output(Values)
  .handler(async ({ input: { id, patch }, context: { inOrg, member } }) => {
    const { customFields, membershipTypeId } = await inOrg((tx) => fieldsOf(tx, id));

    const values = await checkProperties(member.orgId, {
      membershipTypeId,
      current: customFields,
      patch,
      userId: member.userId,
    });

    return inOrg(async (tx) => {
      const latest = await fieldsOf(tx, id);
      const kept = Object.entries(latest.customFields).filter(([field]) => !(field in patch));
      const patched = Object.entries(values).filter(([field]) => field in patch);

      const [row] = await tx
        .update(websiteRegistrations)
        .set({ customFields: Object.fromEntries([...kept, ...patched]) })
        .where(eq(websiteRegistrations.id, id))
        .returning({ customFields: websiteRegistrations.customFields });

      if (!row) throw new ORPCError('NOT_FOUND', { message: 'No such membership application' });

      return row.customFields;
    });
  });

export const registrationReviewProperties = { properties, setProperties };
