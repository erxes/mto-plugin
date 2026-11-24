import { count } from 'drizzle-orm';
import { z } from 'zod';
import { withOrg } from '#/db/client.ts';
import { contacts } from '#/db/schema.ts';
import { read } from './contracts.ts';

const registrationCount = z.number().int().nonnegative();

export const registrationCounts = read
  .route({
    method: 'GET',
    path: '/registration-counts',
    summary: 'Registration counts',
    description: 'Counts MTO-linked registrations by membership type.',
  })
  .input(z.object({}))
  .output(
    z.object({
      total: registrationCount,
      byMembershipType: z.array(
        z.object({ membershipTypeId: z.string(), count: registrationCount }),
      ),
    }),
  )
  .handler(({ context: { orgId } }) =>
    withOrg(orgId, async (tx) => {
      const { membershipTypeId } = contacts;

      const byMembershipType = await tx
        .select({ membershipTypeId, count: count() })
        .from(contacts)
        .groupBy(membershipTypeId)
        .orderBy(membershipTypeId);

      return {
        total: byMembershipType.reduce((total, row) => total + row.count, 0),
        byMembershipType,
      };
    }),
  );
