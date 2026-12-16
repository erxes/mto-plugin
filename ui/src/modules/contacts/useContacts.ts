import type { InferClientOutputs } from '@orpc/client';
import {
  type Icon,
  IconBed,
  IconBuildingStore,
  IconChefHat,
  IconMap2,
  IconRoute,
  IconSchool,
  IconSteeringWheel,
  IconTent,
  IconTicket,
  IconUsersGroup,
} from '@tabler/icons-react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Client } from '@mto/api';
import { toast, useListFilterParams } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { invalidateRegistrationQueries } from '@/registrationReview/cache.ts';
import { orpc, PLUGIN } from '~/orpc.ts';

export type Contact = InferClientOutputs<Client>['companies']['get'];

export type ContactListItem = InferClientOutputs<Client>['companies']['list']['items'][number];

export type ContactType = Contact['contactType'];

export type RegistrationMembershipTypeId = Contact['membershipTypeId'];

export const REGISTRATION_MEMBERSHIP_TYPE_IDS: Record<ContactType, RegistrationMembershipTypeId[]> =
  {
    company: [
      'tour_operator',
      'tourist_camp',
      'hotel',
      'local_community',
      'travel_agent',
      'tourism_service_org',
    ],
    customer: ['tour_guide', 'teacher', 'tourist_transport_driver', 'chef'],
  };

export const REGISTRATION_TYPE_ICONS = {
  tour_operator: IconRoute,
  tourist_camp: IconTent,
  hotel: IconBed,
  local_community: IconUsersGroup,
  travel_agent: IconTicket,
  tour_guide: IconMap2,
  teacher: IconSchool,
  tourism_service_org: IconBuildingStore,
  tourist_transport_driver: IconSteeringWheel,
  chef: IconChefHat,
} satisfies Record<RegistrationMembershipTypeId, Icon>;

export const CONTACT_RECORD_TYPES = {
  company: `${PLUGIN}:company`,
  customer: `${PLUGIN}:customer`,
} as const satisfies Record<ContactType, string>;

export const CONTACT_LIST_PATHS = {
  company: `/${PLUGIN}/companies`,
  customer: `/${PLUGIN}/customers`,
} as const satisfies Record<ContactType, string>;

export const contactTypeOf = (contentType: string): ContactType =>
  contentType === CONTACT_RECORD_TYPES.company ? 'company' : 'customer';

const CONTACT_PROCEDURES = { company: orpc.companies, customer: orpc.customers };

export const contactProcedures = (contactType: ContactType) => CONTACT_PROCEDURES[contactType];

export const useContactText = (contactType: ContactType) => {
  const { t } = useTranslation('mto');

  return contactType === 'company'
    ? {
        title: t('companies', 'Companies'),
        one: t('company', 'Company'),
        add: t('add-company', 'Add company'),
        empty: t('no-companies', 'No companies yet'),
        note: t(
          'add-company-note',
          'Companies are shared with erxes. A name erxes already has adds that company.',
        ),
      }
    : {
        title: t('customers', 'Customers'),
        one: t('customer', 'Customer'),
        add: t('add-customer', 'Add customer'),
        empty: t('no-customers', 'No customers yet'),
        note: t(
          'add-customer-note',
          'Customers are shared with erxes. An email or phone erxes already has adds that customer.',
        ),
      };
};

export const useRegistrationTypeLabels = () => {
  const { t } = useTranslation('mto');

  return {
    tour_operator: t('type-tour-operator', 'Tour operator'),
    tourist_camp: t('type-tourist-camp', 'Resort and tourist camp'),
    hotel: t('type-hotel', 'Hotel'),
    local_community: t('type-local-community', 'Community-based tourism operators and NGOs'),
    travel_agent: t('type-travel-agent', 'Tour agent'),
    tour_guide: t('type-tour-guide', 'Tourist guide and interpreter'),
    teacher: t('type-teacher', 'Teachers and researchers'),
    tourism_service_org: t('type-tourism-service-org', 'Tourism service organization'),
    tourist_transport_driver: t('type-tourist-transport-driver', 'Tourist transport driver'),
    chef: t('type-chef', 'Chef'),
  } satisfies Record<RegistrationMembershipTypeId, string>;
};

export const useContacts = (
  contactType: ContactType,
  membershipTypeId?: RegistrationMembershipTypeId,
  linkedOnly?: boolean,
) => {
  const filters = useListFilterParams();

  return useInfiniteQuery(
    contactProcedures(contactType).list.infiniteOptions({
      input: (cursor: string | undefined) => ({
        cursor,
        membershipTypeId,
        linkedOnly,
        ...filters,
      }),
      initialPageParam: undefined,
      getNextPageParam: (page) => page.nextCursor ?? undefined,
    }),
  );
};

export const useContact = (contactType: ContactType, contactId: string) =>
  useQuery(contactProcedures(contactType).get.queryOptions({ input: { contactId } }));

export const useUpdateContact = (contactType: ContactType) => {
  const queryClient = useQueryClient();
  const procedures = contactProcedures(contactType);

  return useMutation(
    procedures.update.mutationOptions({
      onSuccess: (saved) => {
        queryClient.setQueryData(
          procedures.get.queryKey({ input: { contactId: saved.contactId } }),
          saved,
        );

        return invalidateRegistrationQueries(queryClient);
      },
    }),
  );
};

export const useRemoveContact = (contactType: ContactType) => {
  const { t } = useTranslation('mto');
  const queryClient = useQueryClient();

  return useMutation(
    contactProcedures(contactType).remove.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.key() }),
      onError: (error) => {
        toast({
          variant: 'destructive',
          title: t('delete-failed', 'Could not delete'),
          description: error.message,
        });
      },
    }),
  );
};
