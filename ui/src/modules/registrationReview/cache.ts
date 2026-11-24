import type { QueryClient } from '@tanstack/react-query';
import { orpc } from '~/orpc.ts';

export const invalidateRegistrationQueries = async (cache: QueryClient) => {
  await Promise.all(
    [orpc.registrations, orpc.companies, orpc.customers].map((group) =>
      cache.invalidateQueries({ queryKey: group.key() }),
    ),
  );
};
