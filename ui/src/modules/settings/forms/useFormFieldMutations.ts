import { messageOf } from '@erxes/core-contract/client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import type { RegistrationMembershipTypeId } from '@/contacts/useContacts.ts';
import { useRegistrationForms } from '@/registrationReview/forms/useRegistrationForms.ts';
import { orpc, PLUGIN } from '~/orpc.ts';
import { EMPTY_FORM } from './constants.ts';
import type { FormChange } from './formFieldChanges.ts';

export const useCanManageFormFields = () => useRegistrationForms().data?.canEditSettings ?? false;

export const useEditFormField = (membershipTypeId: RegistrationMembershipTypeId) => {
  const { t } = useTranslation('mto');
  const client = useQueryClient();

  return useMutation({
    scope: { id: `${PLUGIN}.registrationForms` },
    mutationFn: async (change: FormChange) => {
      const { registrationForms } = await client.query({
        ...orpc.settings.registrationForms.queryOptions({ input: {} }),
        staleTime: 'static',
      });

      return orpc.settings.saveRegistrationForm.call({
        membershipTypeId,
        registrationForm: change(registrationForms[membershipTypeId] ?? EMPTY_FORM),
      });
    },
    onSuccess: ({ registrationForms }) => {
      client.setQueryData(
        orpc.settings.registrationForms.queryKey({ input: {} }),
        (data) => data && { ...data, registrationForms },
      );

      void client.invalidateQueries({ queryKey: orpc.settings.key() });
    },
    onError: (error) =>
      toast({
        title: t('settings.forms.saveFailed', 'Could not save the form'),
        description: messageOf(error),
        variant: 'destructive',
      }),
  });
};
