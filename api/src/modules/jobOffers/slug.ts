import { ORPCError } from '@orpc/server';
import { and, eq, like, ne, sql } from 'drizzle-orm';
import type { Tx } from '#/db/client.ts';
import { jobOffers } from './schema.ts';

const CYRILLIC_TO_LATIN: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'ye',
  ё: 'yo',
  ж: 'j',
  з: 'z',
  и: 'i',
  й: 'i',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  ө: 'u',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ү: 'u',
  ф: 'f',
  х: 'kh',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'sh',
  ъ: '',
  ы: 'y',
  ь: 'i',
  э: 'e',
  ю: 'yu',
  я: 'ya',
};

const CYRILLIC_CONSONANT_YE = /([бвгджзйклмнпрстфхцчшщъь])е/gu;
export const SLUG_MAX_LENGTH = 80;

const slugify = (title: string) =>
  title
    .toLowerCase()
    .replace(CYRILLIC_CONSONANT_YE, '$1e')
    .replace(/[а-яёөү]/gu, (letter) => CYRILLIC_TO_LATIN[letter] ?? letter)
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

export const lockJobOfferSlugs = (tx: Tx, orgId: string) =>
  tx.execute(sql`select pg_advisory_xact_lock(hashtext('mto_job_offer_slug'), hashtext(${orgId}))`);

export const resolveJobOfferSlug = async (
  tx: Tx,
  title: string,
  requested?: string,
  existingId?: string,
) => {
  const otherOffer = existingId ? ne(jobOffers.id, existingId) : undefined;

  if (requested) {
    if (await tx.$count(jobOffers, and(otherOffer, eq(jobOffers.slug, requested)))) {
      throw new ORPCError('CONFLICT', { message: 'Slug is already used by another job offer' });
    }

    return requested;
  }

  const base = slugify(title) || 'job';
  const prefix = base.slice(0, SLUG_MAX_LENGTH - 16);

  const rows = await tx
    .select({ slug: jobOffers.slug })
    .from(jobOffers)
    .where(and(otherOffer, like(jobOffers.slug, `${prefix}%`)));

  const taken = new Set(rows.map((row) => row.slug));

  for (let suffix = 1; ; suffix++) {
    const tail = suffix === 1 ? '' : `-${suffix}`;
    const slug = `${base.slice(0, SLUG_MAX_LENGTH - tail.length).replace(/-+$/, '')}${tail}`;

    if (!taken.has(slug)) return slug;
  }
};
