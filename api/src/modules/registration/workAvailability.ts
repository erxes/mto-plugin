import { ORPCError } from '@orpc/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { type Tx, withOrg } from '#/db/client.ts';
import { contacts, websiteRegistrations } from '#/db/schema.ts';
import { ownedBy, type RegistrationCustomer } from './registrations.ts';

export const WorkAvailability = z.object({ availableForWork: z.boolean() });

const notRegistered = () =>
  new ORPCError('NOT_FOUND', { message: 'Register as an individual member first' });

const ownContact = async (tx: Tx, customerId: string) => {
  const [row] = await tx
    .select({ contactId: websiteRegistrations.contactId })
    .from(websiteRegistrations)
    .where(and(ownedBy(customerId), eq(websiteRegistrations.contactType, 'customer')));

  if (!row?.contactId) throw notRegistered();

  return and(eq(contacts.contactType, 'customer'), eq(contacts.contactId, row.contactId));
};

export const workAvailability = (
  { orgId, customerId }: RegistrationCustomer,
  change?: z.infer<typeof WorkAvailability>,
) =>
  withOrg(orgId, async (tx) => {
    const where = await ownContact(tx, customerId);
    const returning = { availableForWork: contacts.availableForWork };

    const [row] = change
      ? await tx.update(contacts).set(change).where(where).returning(returning)
      : await tx.select(returning).from(contacts).where(where);

    if (!row) throw notRegistered();

    return row;
  });
