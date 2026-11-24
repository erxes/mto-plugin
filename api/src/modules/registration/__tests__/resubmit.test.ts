import type { PluginMember } from '@erxes/plugin-sdk';
import { createRouterClient } from '@orpc/server';
import { beforeAll, describe, expect, it } from 'vite-plus/test';
import { PERMISSIONS } from '#/core.ts';
import { withOrg } from '#/db/client.ts';
import { contacts, websiteRegistrations } from '#/db/schema.ts';
import { router } from '#/router.ts';
import { registrationRouter } from '../http.ts';

const ORG = 'org-resubmit';
const ID = 'registration-1';
const permissions: string[] = [PERMISSIONS.registrations.view, PERMISSIONS.registrations.manage];

const staff = createRouterClient(router, {
  context: {
    member: {
      userId: 'staff-1',
      orgId: ORG,
      role: 'member',
      permissions,
      can: (action: string) => permissions.includes(action),
      tier: null,
      access: 'full',
      canChange: () => true,
      saas: false,
      bundles: [],
    } satisfies PluginMember,
  },
});

const applicant = createRouterClient(registrationRouter, {
  context: { customer: { orgId: ORG, customerId: 'customer-1' } },
});

const answers = { lastName: 'Bat', firstName: 'Saraa' };

beforeAll(async () => {
  await withOrg(ORG, async (tx) => {
    await tx.insert(contacts).values({
      orgId: ORG,
      contactType: 'customer',
      contactId: 'customer-1',
      membershipTypeId: 'teacher',
      name: 'Saraa Bat',
      createdBy: 'website',
    });

    await tx.insert(websiteRegistrations).values({
      id: ID,
      orgId: ORG,
      customerId: 'customer-1',
      contactType: 'customer',
      contactId: 'customer-1',
      membershipTypeId: 'teacher',
    });
  });
});

const status = async () => (await applicant.review({})).review?.status;

describe('applicant resubmission', () => {
  it('refuses new answers while staff review the registration', async () => {
    await applicant.submit({ answers });

    await expect(
      applicant.submit({ answers: { ...answers, firstName: 'Sara' } }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await status()).toBe('admin_pending');
  });

  it('sends a rejected registration back for review with the new answers', async () => {
    await staff.registrations.reject({ id: ID, reason: 'Add your photo' });
    expect((await applicant.review({})).review).toMatchObject({
      status: 'rejected',
      rejectionReason: 'Add your photo',
    });

    const { registration } = await applicant.submit({ answers: { ...answers, photo: 'added' } });

    expect(registration.answers).toEqual({ ...answers, photo: 'added' });
    expect((await applicant.review({})).review).toMatchObject({
      status: 'admin_pending',
      rejectionReason: null,
    });
    expect((await staff.registrations.get({ id: ID })).status).toBe('admin_pending');
  });

  it('accepts the same resubmission twice', async () => {
    const { registration } = await applicant.submit({ answers: { ...answers, photo: 'added' } });

    expect(registration.answers).toEqual({ ...answers, photo: 'added' });
  });

  it('keeps a held registration closed to the applicant', async () => {
    await staff.registrations.reject({ id: ID, reason: 'Wrong school' });
    await staff.registrations.setHold({ id: ID, holdStatus: 'suspended' });

    await expect(applicant.submit({ answers })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await status()).toBe('suspended');
  });
});
