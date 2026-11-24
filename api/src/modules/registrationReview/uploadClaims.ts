import { isDeepStrictEqual } from 'node:util';
import { ORPCError } from '@orpc/server';
import { and, eq, gt, inArray, isNotNull, isNull } from 'drizzle-orm';
import type { Tx } from '#/db/client.ts';
import {
  assertOwnedFiles,
  registrationAnswerFileIds,
  registrationFileKey,
} from '#/modules/registration/files.ts';
import { assertProfileImages } from './profile.ts';
import { registrationStaffUploads as uploads } from './uploadSchema.ts';
import { type UploadTarget, uploadTargetColumns } from './uploads.ts';

export const claimRegistrationUploads = async (
  tx: Tx,
  target: UploadTarget,
  userId: string,
  answers: Record<string, unknown>,
  existing: { answers: Record<string, unknown> | null; fileIds: string[] },
) => {
  const previous = existing.answers ?? {};

  const changedAnswers = Object.fromEntries(
    Object.entries(answers).filter(([key, value]) => !isDeepStrictEqual(value, previous[key])),
  );

  const owned = new Set(existing.fileIds);
  const requested = [...registrationAnswerFileIds(changedAnswers)].filter((id) => !owned.has(id));
  const { purpose, targetId, contactType } = uploadTargetColumns(target);

  if (requested.length > 0 && owned.size + requested.length > 100) {
    throw new ORPCError('BAD_REQUEST', {
      message: 'A registration can hold up to 100 attachments',
    });
  }

  const staged = requested.length
    ? await tx
        .select()
        .from(uploads)
        .where(
          and(
            eq(uploads.userId, userId),
            eq(uploads.purpose, purpose),
            eq(uploads.targetId, targetId),
            contactType ? eq(uploads.contactType, contactType) : isNull(uploads.contactType),
            inArray(uploads.fileId, requested),
            isNotNull(uploads.readyAt),
            gt(uploads.expiresAt, new Date()),
          ),
        )
        .for('update')
    : [];

  if (staged.length !== requested.length) {
    throw new ORPCError('BAD_REQUEST', {
      message: 'One of the files is expired or belongs to another registration',
    });
  }

  const fileIds = [...owned, ...requested];

  const profileMedia = new Set(
    staged.flatMap(({ fileId, profileImage, contentType }) =>
      fileId && profileImage === 'yes' && contentType.startsWith('image/')
        ? [registrationFileKey(fileId)]
        : [],
    ),
  );

  assertOwnedFiles(changedAnswers, fileIds);
  assertProfileImages(changedAnswers, previous, profileMedia);

  if (staged.length)
    await tx.delete(uploads).where(
      inArray(
        uploads.id,
        staged.map(({ id }) => id),
      ),
    );

  return fileIds;
};
