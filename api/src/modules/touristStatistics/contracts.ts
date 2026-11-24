import { FilterParam } from '@erxes/plugin-sdk/filter';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { touristArrivals, touristCountries } from './schema.ts';

export const countrySchema = createSelectSchema(touristCountries).omit({ orgId: true });
export const arrivalSchema = createSelectSchema(touristArrivals).omit({ orgId: true });
export const arrivalDetails = arrivalSchema.extend({ countryName: z.string() });

export const countryFields = z.object({
  name: z.string().trim().min(1).max(200),
  code: z.string().trim().max(40).optional(),
  order: z.int32().optional(),
  isActive: z.boolean().optional(),
});

export const arrivalFields = z.object({
  date: z.iso.date().refine((value) => !value.startsWith('0000'), 'Year must be positive'),
  countryId: z.string().min(1),
  count: z.int32().nonnegative(),
});

export const listInput = z.object({
  search: z.string().trim().max(200).optional(),
  filter: FilterParam.optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const recordInput = z.object({ id: z.string().min(1) });
export const removeInput = z.object({ ids: z.array(recordInput.shape.id).min(1) });
export const removeOutput = z.array(recordInput);

export const countryOption = countrySchema.pick({ id: true, name: true, isActive: true });

export const month = z.coerce.number().int().min(1).max(12);
export const year = z.coerce.number().int().min(1).max(9999);
