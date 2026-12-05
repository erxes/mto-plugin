import { ORPCError } from '@orpc/server';
import { z } from 'zod';
import { logger } from '#/logger.ts';

/** How another service says it refused: erxes plugins `{ code, message }`, erxes.io `{ error, message }`. */
const Refusal = z.object({
  code: z.string().optional(),
  error: z.string().optional(),
  message: z.string().optional(),
});

const parsedJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

export interface RemoteCall {
  method: 'GET' | 'POST';
  url: string;
  headers?: Record<string, string>;
  body?: unknown;
  /** The service's name, for the error when it does not answer. */
  service: string;
}

/**
 * A JSON call to another service, answered with `schema`. A refusal passes through with its
 * status, code and message; no answer at all is `502 <SERVICE>_UNREACHABLE`.
 */
export const callRemote = async <S extends z.ZodType>(
  call: RemoteCall,
  schema: S,
): Promise<z.infer<S>> => {
  const unreachable = `${call.service.toUpperCase()}_UNREACHABLE`;

  const response = await fetch(call.url, {
    method: call.method,
    headers: { 'content-type': 'application/json', ...call.headers },
    body: call.body === undefined ? undefined : JSON.stringify(call.body),
    redirect: 'error',
    signal: AbortSignal.timeout(20_000),
  }).catch((error: unknown) => {
    logger.warn({ err: error, url: call.url }, 'remote call failed');

    throw new ORPCError(unreachable, { status: 502, message: `${call.service} did not answer` });
  });

  const body = parsedJson(await response.text());

  if (!response.ok) {
    const refusal = Refusal.safeParse(body);
    const said = refusal.success ? refusal.data : {};

    throw new ORPCError(said.code ?? said.error ?? `${call.service.toUpperCase()}_ERROR`, {
      status: response.status,
      message: said.message ?? `${call.service} answered ${response.status}`,
    });
  }

  const answer = schema.safeParse(body);

  if (!answer.success) {
    throw new ORPCError(unreachable, {
      status: 502,
      message: `${call.service} answered something unexpected`,
    });
  }

  return answer.data;
};
