import { pgTableCreator } from 'drizzle-orm/pg-core';
import { z } from 'zod';

/**
 * Every table is `mto_<name>`: the plugin shares core's database, and core
 * gives its role rights on its own tables only. Name indexes and constraints
 * in full (`mto_items_org_created_idx`).
 */
export const table = pgTableCreator((name) => `mto_${name}`);

export const FieldValues = z.record(z.string(), z.json());

export type FieldValues = z.infer<typeof FieldValues>;

export const FieldValuesPatch = z.record(z.string(), z.json().nullable());
