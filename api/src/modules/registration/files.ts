import { CORE_API_PREFIX } from '@erxes/core-contract';
import { passCoreError } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { config } from '#/config.ts';
import { core } from '#/core.ts';
import { type Tx, withOrg } from '#/db/client.ts';
import { websiteRegistrations } from '#/db/schema.ts';
import type { FieldValuesPatch } from '#/db/table.ts';
import { logger } from '#/logger.ts';
import {
  applicantMayEdit,
  isReady,
  ownedRegistration,
  type RegistrationCustomer,
} from './registrations.ts';

type FieldValues = z.infer<typeof FieldValuesPatch>;

export const MAX_FILE_BYTES = 5 * 1024 * 1024;

const fileName = z
  .string()
  .trim()
  .min(1)
  .max(255)
  .refine((name) => !['.', '..'].includes(name) && !/[\\/\p{Cc}]/u.test(name));

const decode = (header: string) => {
  try {
    return decodeURIComponent(header);
  } catch {
    return header;
  }
};

const startsWith = (body: Buffer, signature: number[]) =>
  signature.every((byte, index) => body[index] === byte);

const fileSignatures = {
  'application/pdf': (body: Buffer) => body.subarray(0, 5).toString() === '%PDF-',
  'image/png': (body: Buffer) => startsWith(body, [137, 80, 78, 71, 13, 10, 26, 10]),
  'image/jpeg': (body: Buffer) => startsWith(body, [255, 216, 255]),
  'image/gif': (body: Buffer) => /^GIF8[79]a$/.test(body.subarray(0, 6).toString()),
  'image/webp': (body: Buffer) =>
    body.subarray(0, 4).toString() === 'RIFF' && body.subarray(8, 12).toString() === 'WEBP',
};

const AllowedMime = z.enum([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
]);

export const checkRegistrationUpload = (
  filename: string | undefined,
  type: string | undefined,
  body: unknown,
  imageOnly = false,
) => {
  const name = fileName.safeParse(filename);
  const mime = AllowedMime.safeParse(type);

  if (
    !name.success ||
    !mime.success ||
    !Buffer.isBuffer(body) ||
    body.length > MAX_FILE_BYTES ||
    (imageOnly && !mime.data.startsWith('image/')) ||
    !fileSignatures[mime.data](body)
  ) {
    throw new ORPCError('BAD_REQUEST', {
      message: imageOnly
        ? 'Send a JPEG, PNG, GIF or WebP image'
        : 'Send a PDF, JPEG, PNG, GIF or WebP file',
    });
  }

  return { name: name.data, contentType: mime.data, body };
};

const editableForUpload = async (tx: Tx, row: Awaited<ReturnType<typeof ownedRegistration>>) => {
  if (!isReady(row)) {
    throw new ORPCError('NOT_FOUND', { message: 'Start a registration before uploading' });
  }

  if (!(await applicantMayEdit(tx, row))) {
    throw new ORPCError('CONFLICT', { message: 'This registration was already submitted' });
  }

  if (row.fileIds.length >= 30) {
    throw new ORPCError('BAD_REQUEST', { message: 'A registration can hold up to 30 files' });
  }

  return row;
};

export const uploadRegistrationFile = async (
  { orgId, customerId }: RegistrationCustomer,
  encodedName: string | undefined,
  type: string | undefined,
  rawBody: unknown,
) => {
  const input = checkRegistrationUpload(decode(encodedName ?? ''), type, rawBody);

  const editable = await withOrg(orgId, async (tx) =>
    editableForUpload(tx, await ownedRegistration(tx, customerId)),
  );

  const { file, discard } = await storeRegistrationFile(orgId, input);

  await withOrg(orgId, async (tx) => {
    const current = await editableForUpload(tx, await ownedRegistration(tx, customerId, true));

    if (editable.id !== current.id) {
      throw new ORPCError('CONFLICT', { message: 'Start registration again' });
    }

    await tx
      .update(websiteRegistrations)
      .set({ fileIds: sql`array_append(${websiteRegistrations.fileIds}, ${file.id})` })
      .where(eq(websiteRegistrations.id, current.id));
  }).catch(async (error: unknown) => {
    if (error instanceof ORPCError) await discard();

    throw error;
  });

  return { key: file.url, name: file.name };
};

export const removeRegistrationFile = async (orgId: string, id: string) => {
  await core
    .forOrg(orgId)
    .files.remove({ id }, { signal: AbortSignal.timeout(15_000) })
    .catch((error: unknown) => {
      if (error instanceof ORPCError && error.code === 'NOT_FOUND') return;

      throw error;
    });
};

export const storeRegistrationFile = async (
  orgId: string,
  { name, contentType, body }: ReturnType<typeof checkRegistrationUpload>,
  onCreated?: (id: string) => Promise<void>,
) => {
  const files = core.forOrg(orgId).files;

  const { file, upload } = await files
    .createUpload({ name, contentType, size: body.length })
    .catch(passCoreError('files'));

  const discard = () =>
    removeRegistrationFile(orgId, file.id).catch((error: unknown) => {
      logger.warn({ err: error, fileId: file.id }, 'could not remove unclaimed registration file');
    });

  const complete = await (async () => {
    await onCreated?.(file.id);

    const put = await fetch(new URL(upload.url, config.coreUrl), {
      method: upload.method,
      headers: upload.headers,
      body: Uint8Array.from(body),
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    }).catch(() => null);

    if (!put?.ok) throw new ORPCError('BAD_GATEWAY', { message: 'Core could not store the file' });

    return files.complete({ id: file.id }).catch(passCoreError('files'));
  })().catch(async (error: unknown) => {
    await discard();

    throw error;
  });

  return { file: complete, discard };
};

const filePrefix = `${CORE_API_PREFIX}/files/`;

export const registrationFileKey = (id: string) =>
  `${filePrefix}${encodeURIComponent(id)}/download`;

const registrationFileId = (key: unknown) => {
  if (typeof key !== 'string' || !key.startsWith(filePrefix) || !key.endsWith('/download'))
    return null;

  const id = decode(key.slice(filePrefix.length, -'/download'.length));

  return id.length > 0 && id.length <= 64 && registrationFileKey(id) === key ? id : null;
};

const FileKeys = z.array(z.string()).min(1);

const fileIdsOf = (value: unknown) => {
  const keys = FileKeys.safeParse(value);
  const ids = keys.success ? keys.data.flatMap((key) => registrationFileId(key) ?? []) : [];

  return keys.success && ids.length === keys.data.length ? ids : null;
};

export const registrationFileValues = async (
  orgId: string,
  values: FieldValues,
  fileIds: string[],
): Promise<FieldValues> => {
  const files = core.forOrg(orgId).files;

  const entries = await Promise.all(
    Object.entries(values).map(async ([key, value]): Promise<[string, FieldValues[string]]> => {
      const ids = fileIdsOf(value);

      if (!ids) return [key, value];

      if (ids.some((id) => !fileIds.includes(id))) {
        throw new ORPCError('BAD_REQUEST', {
          message: 'One of the files belongs to another registration',
        });
      }

      const listed = await Promise.all(
        ids.map((id) =>
          files.get({ id }, { signal: AbortSignal.timeout(5_000) }).catch(passCoreError('files')),
        ),
      );

      return [
        key,
        listed.map((file) => ({
          id: file.id,
          name: file.name,
          type: file.contentType,
          size: file.size,
        })),
      ];
    }),
  );

  return Object.fromEntries(entries);
};

export const registrationFileNames = async (orgId: string, ids: string[]) => {
  const files = core.forOrg(orgId).files;

  const named = await Promise.all(
    ids.map((id) =>
      files
        .get({ id }, { signal: AbortSignal.timeout(5_000) })
        .then((file) => [registrationFileKey(id), file.name] as const)
        .catch(() => null),
    ),
  );

  return Object.fromEntries(named.filter((entry) => entry !== null));
};

export const registrationAnswerFileIds = (answers: Record<string, unknown>) => {
  const files = new Set<string>();
  const values = Object.values(answers);

  for (const value of values) {
    if (value && typeof value === 'object') {
      for (const nested of Object.values(value)) values.push(nested);
    }

    const id = registrationFileId(value);

    if (id) files.add(id);
  }

  return files;
};

export const assertOwnedFiles = (answers: Record<string, unknown>, fileIds: string[]) => {
  const owned = new Set(fileIds.map(registrationFileKey));
  const values = Object.values(answers);

  for (const value of values) {
    if (value && typeof value === 'object') {
      for (const nested of Object.values(value)) values.push(nested);
    }

    if (typeof value !== 'string') continue;

    const pathname = URL.parse(value, config.corePublicUrl)?.pathname ?? '';

    if (decode(pathname).startsWith(filePrefix) && !owned.has(value)) {
      throw new ORPCError('BAD_REQUEST', {
        message: 'One of the files belongs to another registration',
      });
    }
  }
};
