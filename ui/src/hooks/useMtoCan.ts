import { orpc as core } from '@erxes/core-contract/client';
import { useQuery } from '@tanstack/react-query';

export const useMtoCan = () => {
  const { data } = useQuery(core.auth.me.queryOptions({ staleTime: 60_000, retry: false }));

  return (action: string) => data?.permissions.includes(`mto.${action}`) ?? false;
};
