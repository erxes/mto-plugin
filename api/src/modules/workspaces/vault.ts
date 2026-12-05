import { core } from '#/core.ts';

/** Keeps `value` in core's vault (scope `secrets:write`): a new secret, or `id`'s new value. */
export const seal = async (orgId: string, value: string, id: string | null) => {
  const secrets = core.forOrg(orgId).secrets;

  return (id ? await secrets.replace({ id, value }) : await secrets.save({ value })).id;
};

/** A secret's value from core's vault. */
export const unseal = async (orgId: string, id: string) =>
  (await core.forOrg(orgId).secrets.read({ id })).value;
