import { sql } from 'drizzle-orm';
import type { Tx } from '#/db/client.ts';
import { websiteRegistrations as applications } from '#/db/schema.ts';
import { listRegistrationFees } from '#/modules/settings/fees.ts';
import { mtoSettings } from '#/modules/settings/schema.ts';

/** Each membership type's yearly fee, leaving out one-time fees. */
export const annualFees = async (tx: Tx) => {
  const [settings] = await tx
    .select({ registrationFees: mtoSettings.registrationFees })
    .from(mtoSettings)
    .limit(1);

  return new Map(
    listRegistrationFees(settings?.registrationFees ?? {})
      .filter(({ oneTime }) => !oneTime)
      .map(({ membershipTypeId, amount }) => [membershipTypeId, amount]),
  );
};

/** A registration's yearly fee, from its membership type. */
export const feeOf = (fees: Map<string, number>) =>
  sql<number>`case ${applications.membershipTypeId} ${sql.join(
    [...fees].map(([type, amount]) => sql`when ${type} then ${amount}::integer`),
    sql` `,
  )} else 0 end`;
