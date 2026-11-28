import { index, integer, text, timestamp } from 'drizzle-orm/pg-core';
import { table } from '#/db/table.ts';

export const registrationReviews = table(
  'registration_reviews',
  {
    id: text().primaryKey(),
    orgId: text().notNull(),
    adminApprovedAt: timestamp({ withTimezone: true }),
    adminApprovedBy: text(),
    ceoApprovedAt: timestamp({ withTimezone: true }),
    ceoApprovedBy: text(),
    rejectedAt: timestamp({ withTimezone: true }),
    rejectedBy: text(),
    rejectionReason: text(),
    holdStatus: text({ enum: ['materials_ended', 'suspended'] }),
    manualStatus: text({ enum: ['active', 'expired'] }),
    joiningFee: integer(),
    joiningInvoiceId: text(),
    joiningInvoiceKey: text(),
    invoiceLease: text(),
    paymentStatus: text({ enum: ['unpaid', 'manual_verified', 'paid'] })
      .notNull()
      .default('unpaid'),
    paymentReference: text(),
    paidAt: timestamp({ withTimezone: true }),
    membershipValidUntil: timestamp({ withTimezone: true }),
    renewalFee: integer(),
    renewalInvoiceId: text(),
    renewalInvoiceKey: text(),
    renewalReference: text(),
    renewedAt: timestamp({ withTimezone: true }),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (review) => [index('mto_registration_reviews_org_idx').on(review.orgId, review.id)],
);
