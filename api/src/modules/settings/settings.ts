import { passCoreError } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { sql } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { core, PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { callsCore, reads, writes } from '#/orpc.ts';
import { listRegistrationFees, RegistrationFee, RegistrationFeeChange } from './fees.ts';
import { mtoSettings } from './schema.ts';

const SettingsFields = createSelectSchema(mtoSettings).pick({
  instanceId: true,
  ceoUserIds: true,
  websitePortalId: true,
});

const Settings = SettingsFields.extend({
  registrationFees: z.array(RegistrationFee),
  canEditSettings: z.boolean(),
  canEditCeoUsers: z.boolean(),
  instanceIdReadOnly: z.boolean(),
});

type SettingsPatch = Partial<Omit<typeof mtoSettings.$inferInsert, 'id' | 'orgId'>>;

const save = async (tx: Tx, orgId: string, patch: SettingsPatch) => {
  const [row] = await tx
    .insert(mtoSettings)
    .values({ orgId, ...patch })
    .onConflictDoUpdate({
      target: mtoSettings.orgId,
      set: {
        ...patch,
        ...(patch.registrationFees && {
          registrationFees: sql`${mtoSettings.registrationFees} || excluded.registration_fees`,
        }),
      },
    })
    .returning();

  if (!row) throw new ORPCError('INTERNAL_SERVER_ERROR');

  return row;
};

const get = reads(PERMISSIONS.settings.view)
  .route({ method: 'GET' })
  .input(z.object({}))
  .output(Settings)
  .handler(async ({ context: { tx, member } }) => {
    const [saved] = await tx.select().from(mtoSettings).limit(1);
    const canEditSettings = member.canChange() && member.can(PERMISSIONS.settings.manage);

    return {
      instanceId: member.saas ? member.orgId : (saved?.instanceId ?? ''),
      ceoUserIds: saved?.ceoUserIds ?? [],
      websitePortalId: saved?.websitePortalId ?? null,
      registrationFees: listRegistrationFees(saved?.registrationFees ?? {}),
      canEditSettings,
      canEditCeoUsers: canEditSettings && member.role === 'owner',
      instanceIdReadOnly: member.saas,
    };
  });

const saveInstanceId = writes(PERMISSIONS.settings.manage)
  .input(z.strictObject({ instanceId: z.string().trim().max(200) }))
  .output(SettingsFields.pick({ instanceId: true }))
  .handler(async ({ input, context: { tx, member } }) => {
    if (member.saas) {
      throw new ORPCError('FORBIDDEN', { message: 'The organization ID is used in SaaS mode' });
    }

    const { instanceId } = await save(tx, member.orgId, input);

    return { instanceId };
  });

const saveCeoUsers = callsCore(PERMISSIONS.settings.manage)
  .input(
    z.strictObject({
      ceoUserIds: z
        .array(
          z
            .string()
            .trim()
            .max(200)
            .regex(/^[^,\s]+$/),
        )
        .max(100),
    }),
  )
  .output(SettingsFields.pick({ ceoUserIds: true }))
  .handler(async ({ input, context: { inOrg, member } }) => {
    if (member.role !== 'owner') {
      throw new ORPCError('FORBIDDEN', {
        message: 'Only the organization owner can change executive directors',
      });
    }

    const ceoUserIds = [...new Set(input.ceoUserIds)];

    if (ceoUserIds.length) {
      const { data } = await core
        .forOrg(member.orgId)
        .users.list({ ids: ceoUserIds.join(','), status: 'active', limit: 100 })
        .catch(passCoreError('team members'));

      const activeIds = new Set(data.map(({ id }) => id));

      if (ceoUserIds.some((id) => !activeIds.has(id))) {
        throw new ORPCError('BAD_REQUEST', {
          message: 'Choose active members of this organization',
        });
      }
    }

    await inOrg((tx) => save(tx, member.orgId, { ceoUserIds }));

    return { ceoUserIds };
  });

const saveWebsitePortal = callsCore(PERMISSIONS.settings.manage)
  .input(z.strictObject({ portalId: z.string().trim().min(1).max(64) }))
  .output(SettingsFields.pick({ websitePortalId: true }))
  .handler(async ({ input, context: { inOrg, member } }) => {
    const { portalId } = await core
      .forOrg(member.orgId)
      .portals.attach({ id: input.portalId, recordId: 'website' })
      .catch(passCoreError('portals'));

    await inOrg((tx) => save(tx, member.orgId, { websitePortalId: portalId }));

    return { websitePortalId: portalId };
  });

const saveRegistrationFees = writes(PERMISSIONS.settings.manage)
  .input(
    z
      .strictObject({
        registrationFees: z
          .array(RegistrationFeeChange)
          .min(1)
          .max(RegistrationFeeChange.shape.feeKey.options.length),
      })
      .refine(
        ({ registrationFees }) =>
          new Set(registrationFees.map(({ feeKey }) => feeKey)).size === registrationFees.length,
        { message: 'Each registration fee may be changed once' },
      ),
  )
  .output(Settings.pick({ registrationFees: true }))
  .handler(async ({ input, context: { tx, member } }) => {
    const overrides = Object.fromEntries(
      input.registrationFees.map(({ feeKey, amount }) => [feeKey, amount]),
    );

    const saved = await save(tx, member.orgId, { registrationFees: overrides });

    return { registrationFees: listRegistrationFees(saved.registrationFees) };
  });

export const settingsProcedures = {
  get,
  saveInstanceId,
  saveCeoUsers,
  saveWebsitePortal,
  saveRegistrationFees,
};
