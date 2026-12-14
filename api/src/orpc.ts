import type { PluginCall, PluginMember } from '@erxes/plugin-sdk';
import { ORPCError, os } from '@orpc/server';
import { type Tx, withOrg } from '#/db/client.ts';

/** server.ts has verified the session token: `context.member` is the signed-in member. */
const base = os.$context<{ member: PluginMember | PluginCall }>();

type RequiredAction = string | readonly string[];

const allow = (member: PluginMember | PluginCall, required: RequiredAction, change: boolean) => {
  const actions = typeof required === 'string' ? [required] : required;

  if (!actions.some((action) => member.can(action))) {
    throw new ORPCError('FORBIDDEN', {
      message: `You need the ${actions.join(' or ')} permission`,
    });
  }

  if (change && 'plugin' in member) {
    throw new ORPCError('FORBIDDEN', { message: 'Plugin calls are read-only' });
  }

  if (change && !member.canChange()) {
    throw new ORPCError('FORBIDDEN', { message: 'Read-only: this plugin left your plan' });
  }
};

const inOrg = (action: RequiredAction, change: boolean) =>
  base.middleware(({ context: { member }, next }) => {
    allow(member, action, change);

    return withOrg(member.orgId, async (tx) => next({ context: { tx } }));
  });

/** A read: the member holds `action`; `context.tx` is their organisation's transaction. */
export const reads = (action: RequiredAction) => base.use(inOrg(action, false));

/** A change: like `reads`, and refused while the organisation is read-only. */
export const writes = (action: RequiredAction) => base.use(inOrg(action, true));

const withCore = (action: RequiredAction, change: boolean) =>
  base.use(({ context: { member }, next }) => {
    allow(member, action, change);

    return next({
      context: { inOrg: <T>(fn: (tx: Tx) => Promise<T>) => withOrg(member.orgId, fn) },
    });
  });

export const callsCore = (action: RequiredAction) => withCore(action, true);
export const readsCore = (action: RequiredAction) => withCore(action, false);
