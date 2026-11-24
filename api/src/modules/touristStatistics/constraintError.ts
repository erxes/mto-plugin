import { ORPCError } from '@orpc/server';
import { foreignKeyViolation, uniqueViolation } from '#/db/client.ts';
import { ARRIVAL_COUNTRY_FK, ARRIVAL_DATE_COUNTRY_INDEX, COUNTRY_NAME_INDEX } from './schema.ts';

const duplicateMessages = new Map([
  [COUNTRY_NAME_INDEX, 'A country with this name already exists'],
  [ARRIVAL_DATE_COUNTRY_INDEX, 'An arrival count already exists for this country and date'],
]);

export const writeError =
  (reference: 'arrival' | 'country') =>
  (error: unknown): never => {
    const duplicate = uniqueViolation(error);
    const message = duplicate && duplicateMessages.get(duplicate);

    if (message) throw new ORPCError('CONFLICT', { message });

    if (foreignKeyViolation(error) === ARRIVAL_COUNTRY_FK) {
      if (reference === 'country') {
        throw new ORPCError('CONFLICT', {
          message: 'A country with arrival counts cannot be removed',
        });
      }

      throw new ORPCError('BAD_REQUEST', { message: 'No such country' });
    }

    throw error;
  };
