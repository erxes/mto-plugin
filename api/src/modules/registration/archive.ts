import { and, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import type { Tx } from '#/db/client.ts';
import { websiteRegistrations } from '#/db/schema.ts';
import type { ContactType } from '#/modules/sync/copies.ts';

export const archiveRegistrations = async (
  tx: Tx,
  contactType: ContactType,
  removedContactIds: string[],
  removedCustomerIds: string[] = [],
) => {
  if (!removedContactIds.length && !removedCustomerIds.length) return;

  const { archivedAt, contactId, customerId } = websiteRegistrations;

  await tx
    .update(websiteRegistrations)
    .set({ archivedAt: sql`now()`, archivedContactId: contactId, contactId: null })
    .where(
      and(
        isNull(archivedAt),
        or(
          and(
            eq(websiteRegistrations.contactType, contactType),
            inArray(contactId, removedContactIds),
          ),
          inArray(customerId, removedCustomerIds),
        ),
      ),
    );
};
