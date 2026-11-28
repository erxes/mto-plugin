import type { Client } from '@mto/api';
import type { InferClientOutputs } from '@orpc/client';
import { useQuery } from '@tanstack/react-query';
import { orpc } from '~/orpc.ts';

type RegistrationForms = InferClientOutputs<Client>['settings']['registrationForms'];

export type RegistrationForm = RegistrationForms['registrationForms'][string];

export const useRegistrationForms = () =>
  useQuery(orpc.settings.registrationForms.queryOptions({ input: {} }));
