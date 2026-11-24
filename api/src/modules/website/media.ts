import { config } from '#/config.ts';
import { core } from '#/core.ts';
import { isInlinePng } from '#/modules/partners/schema.ts';

const filePath = /^\/core\/v1\/files\/([\w-]+)\/download$/;

export const webUrl = (value: string, base?: string) => {
  const url = URL.parse(value, base);

  return url &&
    (url.protocol === 'https:' || url.protocol === 'http:') &&
    !url.username &&
    !url.password
    ? url
    : null;
};

const fileId = (value: string) => {
  const url = webUrl(value, config.corePublicUrl);

  if (!url) return undefined;

  if (
    url.origin === new URL(config.coreUrl).origin ||
    url.origin === new URL(config.corePublicUrl).origin
  ) {
    return filePath.exec(url.pathname)?.[1];
  }

  return undefined;
};

export const publicFileUrls = (orgId: string) => {
  const getFile = (id: string) =>
    core
      .forOrg(orgId)
      .files.get({ id })
      .catch(() => null);

  const files = new Map<string, ReturnType<typeof getFile>>();

  return async (value: string, accepts: (contentType: string) => boolean) => {
    const id = fileId(value);

    if (!id) return webUrl(value) ? value : '';

    let lookup = files.get(id);

    if (!lookup) {
      lookup = getFile(id);
      files.set(id, lookup);
    }

    const file = await lookup;

    return file?.downloadUrl && accepts(file.contentType)
      ? (webUrl(file.downloadUrl, config.corePublicUrl)?.href ?? '')
      : '';
  };
};

export const imageUrl = async (orgId: string, value: string) =>
  isInlinePng(value)
    ? value
    : publicFileUrls(orgId)(value, (contentType) => contentType.startsWith('image/'));

export const publicImages = <Key extends string, Row extends Record<Key, string>>(
  orgId: string,
  rows: Row[],
  key: Key,
) => {
  const urls = new Map<string, Promise<string>>();

  return Promise.all(
    rows.map(async (row) => {
      const value = row[key];
      let url = urls.get(value);

      if (!url) {
        url = imageUrl(orgId, value);
        urls.set(value, url);
      }

      return { ...row, [key]: await url };
    }),
  );
};
