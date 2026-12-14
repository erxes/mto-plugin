import {
  IconBriefcase,
  IconBuilding,
  IconCalendarEvent,
  IconCategory,
  IconChartBar,
  IconChartPie,
  IconHeartHandshake,
  IconHome,
  IconLayoutGrid,
  IconLock,
  IconSitemap,
  IconUser,
  IconUsers,
  IconUsersGroup,
  IconWorld,
} from '@tabler/icons-react';
import { NavigationMenuGroup, NavigationMenuLinkItem } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import {
  CONTACT_LIST_PATHS,
  type ContactType,
  REGISTRATION_MEMBERSHIP_TYPE_IDS,
  REGISTRATION_TYPE_ICONS,
  useRegistrationTypeLabels,
} from '@/contacts/useContacts.ts';
import {
  applicationCount,
  type ApplicationSummaryRow,
  useApplicationSummary,
} from '@/registrationReview/queueSummary.ts';
import { useMtoCan } from '~/hooks/useMtoCan.ts';
import { PLUGIN } from '~/orpc.ts';
import { NavFold, type NavFoldLink } from './NavFold.tsx';

const CONTACT_TYPES: ContactType[] = ['company', 'customer'];
const TYPE_ORDER = Object.keys(REGISTRATION_TYPE_ICONS);
const STATISTICS = `/${PLUGIN}/tourist-statistics`;
const EVENTS = `/${PLUGIN}/events`;
const PRIVATE_EVENTS = `/${PLUGIN}/private-events`;
const CATEGORIES = `/${PLUGIN}/categories`;

const useContentLinks = () => {
  const { t } = useTranslation('mto');
  const can = useMtoCan();

  return [
    {
      to: `/${PLUGIN}/my-branch`,
      name: t('my-branch', 'My branch'),
      icon: IconHome,
      visible: can('branch_statistics.view') && !can('registration.view'),
    },
    {
      to: `/${PLUGIN}/members`,
      name: t('members', 'Members'),
      icon: IconUsersGroup,
      visible: can('company.view'),
    },
    {
      to: `/${PLUGIN}/branches`,
      name: t('branches', 'Branch associations'),
      icon: IconSitemap,
      visible: can('branch.view') || can('branch_statistics.view'),
    },
    {
      to: `/${PLUGIN}/partners`,
      name: t('partners', 'Partners'),
      icon: IconHeartHandshake,
      visible: can('partner.view'),
    },
    {
      to: `/${PLUGIN}/job-offers`,
      name: t('job-offers', 'Job offers'),
      icon: IconBriefcase,
      visible: can('job_offer.view') || can('job_offer.branch_manage'),
    },
  ].filter((link) => link.visible);
};

const ContentNavigation = ({ hasRegistrations }: { hasRegistrations: boolean }) => {
  const { t } = useTranslation('mto');
  const { pathname } = useLocation();
  const can = useMtoCan();

  // Branch managers (no `event.view`) only have their private events.
  const canPublicEvents = can('event.view');
  const canEvents = canPublicEvents || can('event.branch_manage');
  const canCategories = can('category.view');
  const canStatistics = can('tourist_statistics.view');
  const statistics = t('tourist-statistics', 'Tourist statistics');

  const links = useContentLinks();

  const statisticsLinks: NavFoldLink[] = [
    {
      to: STATISTICS,
      name: t('overview', 'Overview'),
      icon: IconChartBar,
      isActive: pathname === STATISTICS,
    },
    { to: `${STATISTICS}/counts`, name: t('tourist-counts', 'Tourist counts'), icon: IconUsers },
    { to: `${STATISTICS}/countries`, name: t('countries', 'Countries'), icon: IconWorld },
  ];

  const eventLinks: NavFoldLink[] = [
    ...(canPublicEvents
      ? [{ to: EVENTS, name: t('events', 'Events'), icon: IconCalendarEvent }]
      : []),
    ...(canEvents
      ? [{ to: PRIVATE_EVENTS, name: t('private-events', 'Private events'), icon: IconLock }]
      : []),
    ...(canCategories
      ? [{ to: CATEGORIES, name: t('categories', 'Categories'), icon: IconCategory }]
      : []),
  ];

  if (!links.length && !canStatistics && !eventLinks.length) return null;

  return (
    <NavigationMenuGroup name={t('content', 'Content')} separate={hasRegistrations}>
      {links.map(({ to, name, icon }) => (
        <NavigationMenuLinkItem
          key={to}
          to={to}
          name={name}
          icon={icon}
          label={<span className="min-w-0 flex-1 truncate">{name}</span>}
        />
      ))}
      {canStatistics && (
        <NavFold
          icon={IconChartBar}
          name={statistics}
          links={statisticsLinks}
          defaultOpen={false}
        />
      )}
      {eventLinks.length > 0 && (
        <NavFold
          icon={IconCalendarEvent}
          name={t('events', 'Events')}
          links={eventLinks}
          defaultOpen={false}
        />
      )}
    </NavigationMenuGroup>
  );
};

const CONTACT_GROUP_ICONS = { company: IconBuilding, customer: IconUser };

const RegistrationTypeGroup = ({
  contactType,
  summary,
}: {
  contactType: ContactType;
  summary?: ApplicationSummaryRow[];
}) => {
  const { t } = useTranslation('mto');
  const labels = useRegistrationTypeLabels();

  const ids = REGISTRATION_MEMBERSHIP_TYPE_IDS[contactType].toSorted(
    (first, second) => TYPE_ORDER.indexOf(first) - TYPE_ORDER.indexOf(second),
  );

  return (
    <NavFold
      icon={CONTACT_GROUP_ICONS[contactType]}
      name={
        contactType === 'company'
          ? t('organizations', 'Organizations')
          : t('individuals', 'Individuals')
      }
      links={ids.map((id) => ({
        to: `${CONTACT_LIST_PATHS[contactType]}/${id}`,
        name: labels[id],
        icon: REGISTRATION_TYPE_ICONS[id],
        count: summary ? applicationCount(summary, id) : undefined,
      }))}
    />
  );
};

export const MtoSidebar = () => {
  const { t } = useTranslation('mto');
  const can = useMtoCan();
  const canViewApplications = can('registration.view');
  const contactTypes = CONTACT_TYPES.filter((contactType) => can(`${contactType}.view`));
  const hasRegistrations = contactTypes.length > 0 || canViewApplications;

  const summary = useApplicationSummary({
    linkedOnly: true,
    enabled: canViewApplications && contactTypes.length > 0,
  });

  return (
    <>
      {hasRegistrations && (
        <NavigationMenuGroup name={t('registrations', 'Registrations')} separate={false}>
          {canViewApplications && (
            <NavigationMenuLinkItem
              to="/mto/registrations/overview"
              name={t('overview', 'Overview')}
              icon={IconLayoutGrid}
            />
          )}
          {canViewApplications && (
            <NavigationMenuLinkItem
              to="/mto/membership-statistics"
              name={t('membership-statistics', 'Membership statistics')}
              icon={IconChartPie}
            />
          )}
          {contactTypes.map((contactType) => (
            <RegistrationTypeGroup
              key={contactType}
              contactType={contactType}
              summary={summary.data}
            />
          ))}
        </NavigationMenuGroup>
      )}
      <ContentNavigation hasRegistrations={hasRegistrations} />
    </>
  );
};
