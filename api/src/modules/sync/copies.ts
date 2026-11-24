import type { Company, Customer } from '@erxes/core-contract';
import { and, eq, inArray, lt } from 'drizzle-orm';
import type { Tx } from '#/db/client.ts';
import { type CONTACT_TYPES, contacts } from '#/db/schema.ts';
import { archiveRegistrations } from '#/modules/registration/archive.ts';

export type ContactType = (typeof CONTACT_TYPES)[number];

const customerName = (customer: Customer) =>
  [customer.firstName, customer.middleName, customer.lastName].filter(Boolean).join(' ');

export const companyCopy = (company: Company) => ({
  name: company.primaryName,
  email: company.primaryEmail,
  phone: company.primaryPhone,
  syncedAt: new Date(company.updatedAt),
});

export const customerCopy = (customer: Customer) => ({
  name: customerName(customer) || customer.primaryPhone || customer.primaryEmail || '',
  email: customer.primaryEmail,
  phone: customer.primaryPhone,
  syncedAt: new Date(customer.updatedAt),
});

export type ContactCopy = ReturnType<typeof companyCopy>;

export const isContact = (contactType: ContactType, contactId: string) =>
  and(eq(contacts.contactType, contactType), eq(contacts.contactId, contactId));

export const refreshContact = (
  tx: Tx,
  contactType: ContactType,
  contactId: string,
  copy: ContactCopy,
) =>
  tx
    .update(contacts)
    .set(copy)
    .where(and(isContact(contactType, contactId), lt(contacts.syncedAt, copy.syncedAt)));

const contactsOfType = (contactType: ContactType, ids: string[]) =>
  and(eq(contacts.contactType, contactType), inArray(contacts.contactId, ids));

const lockContacts = (tx: Tx, contactType: ContactType, ids: string[]) =>
  tx
    .select({ contactId: contacts.contactId, name: contacts.name })
    .from(contacts)
    .where(contactsOfType(contactType, ids))
    .orderBy(contacts.contactId)
    .for('update');

const detachAndRemove = async (
  tx: Tx,
  contactType: ContactType,
  contactIds: string[],
  customerIds: string[],
) => {
  await archiveRegistrations(tx, contactType, contactIds, customerIds);

  if (contactIds.length) await tx.delete(contacts).where(contactsOfType(contactType, contactIds));
};

export const removeContacts = async (
  tx: Tx,
  contactType: ContactType,
  ids: string[],
  customerIds: string[] = [],
) => {
  const linked = await lockContacts(tx, contactType, ids);

  await detachAndRemove(
    tx,
    contactType,
    linked.map(({ contactId }) => contactId),
    customerIds,
  );

  return linked;
};

export const mergeContacts = async (
  tx: Tx,
  contactType: ContactType,
  keepId: string,
  mergedIds: string[],
) => {
  const linked = await lockContacts(tx, contactType, [keepId, ...mergedIds]);
  const ids = linked.map((row) => row.contactId);
  const moved = ids.includes(keepId) ? undefined : ids[0];
  const dropped = ids.filter((id) => id !== keepId && id !== moved);
  const customerIds = contactType === 'customer' ? mergedIds.filter((id) => id !== keepId) : [];

  await detachAndRemove(tx, contactType, dropped, customerIds);

  if (moved) {
    await tx.update(contacts).set({ contactId: keepId }).where(isContact(contactType, moved));
  }
};
