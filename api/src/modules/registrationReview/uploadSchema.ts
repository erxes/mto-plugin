import { index, text, timestamp, unique } from 'drizzle-orm/pg-core';
import { table } from '#/db/table.ts';

export const registrationStaffUploads = table(
  'registration_staff_uploads',
  {
    id: text().primaryKey(),
    orgId: text().notNull(),
    userId: text().notNull(),
    purpose: text({ enum: ['create', 'answers', 'profile'] }).notNull(),
    targetId: text().notNull(),
    contactType: text({ enum: ['company', 'customer'] }),
    fileId: text(),
    contentType: text().notNull(),
    profileImage: text({ enum: ['yes', 'no'] }).notNull(),
    readyAt: timestamp({ withTimezone: true }),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
  },
  (row) => [
    unique('mto_registration_staff_uploads_file_key').on(row.orgId, row.fileId),
    index('mto_registration_staff_uploads_expiry_idx').on(row.orgId, row.expiresAt, row.id),
    index('mto_registration_staff_uploads_user_idx').on(row.orgId, row.userId, row.expiresAt),
  ],
);
