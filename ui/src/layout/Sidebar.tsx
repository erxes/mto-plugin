import {
  IconBriefcase,
  IconBuilding,
  IconCalendarEvent,
  IconCategory,
  IconChartBar,
  IconChartPie,
  IconChevronDown,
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
import {
  cn,
  NavigationMenuGroup,
  NavigationMenuLinkItem,
  Sidebar,
  TextOverflowTooltip,
} from 'erxes-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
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

const CONTACT_TYPES: ContactType[] = ['company', 'customer'];
const TYPE_ORDER = Object.keys(REGISTRATION_TYPE_ICONS);
const STATISTICS = `/${PLUGIN}/tourist-statistics`;
const EVENTS = `/${PLUGIN}/events`;
const PRIVATE_EVENTS = `/${PLUGIN}/private-events`;
const CATEGORIES = `/${PLUGIN}/categories`;

const isIn = (pathname: string, section: string) =>
  pathname === section || pathname.startsWith(`${section}/`);

const EventNavigation = ({
  name,
  canEvents,
  canPublicEvents,
  canCategories,
}: {
  name: string;
  canEvents: boolean;
  canPublicEvents: boolean;
  canCategories: boolean;
}) => {
  const { t } = useTranslation('mto');

  return (
    <NavigationMenuGroup name={name}>
      {canPublicEvents && (
        <NavigationMenuLinkItem to={EVENTS} name={name} icon={IconCalendarEvent} />
      )}
      {canEvents && (
        <NavigationMenuLinkItem
          to={PRIVATE_EVENTS}
          name={t('private-events', 'Private events')}
          icon={IconLock}
        />
      )}
      {canCategories && (
        <NavigationMenuLinkItem
          to={CATEGORIES}
          name={t('categories', 'Categories')}
          icon={IconCategory}
        />
      )}
    </NavigationMenuGroup>
  );
};

const useContentLinks = ({
  canEvents,
  canPublicEvents,
  canCategories,
  isEvents,
}: {
  canEvents: boolean;
  canPublicEvents: boolean;
  canCategories: boolean;
  isEvents: boolean;
}) => {
  const { t } = useTranslation('mto');
  const can = useMtoCan();
  const events = t('events', 'Events');
  const statistics = t('tourist-statistics', 'Tourist statistics');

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
      visible: can('job_offer.view'),
    },
    {
      to: STATISTICS,
      name: statistics,
      icon: IconChartBar,
      visible: can('tourist_statistics.view'),
    },
    {
      to: canPublicEvents ? EVENTS : canEvents ? PRIVATE_EVENTS : CATEGORIES,
      name: events,
      icon: IconCalendarEvent,
      isActive: isEvents,
      visible: canEvents || canCategories,
    },
  ].filter((link) => link.visible);
};

const ContentNavigation = ({ hasRegistrations }: { hasRegistrations: boolean }) => {
  const { t } = useTranslation('mto');
  const { pathname } = useLocation();
  const can = useMtoCan();

  const isEvents =
    isIn(pathname, EVENTS) || isIn(pathname, PRIVATE_EVENTS) || isIn(pathname, CATEGORIES);

  // Branch managers (no `event.view`) only have their private events.
  const canPublicEvents = can('event.view');
  const canEvents = canPublicEvents || can('event.branch_manage');
  const canCategories = can('category.view');
  const canStatistics = can('tourist_statistics.view');
  const events = t('events', 'Events');
  const statistics = t('tourist-statistics', 'Tourist statistics');

  const links = useContentLinks({ canEvents, canPublicEvents, canCategories, isEvents });

  if (!links.length) return null;

  return (
    <>
      <NavigationMenuGroup name={t('content', 'Content')} separate={hasRegistrations}>
        {links.map(({ to, name, icon, isActive }) => (
          <NavigationMenuLinkItem
            key={to}
            to={to}
            name={name}
            icon={icon}
            isActive={isActive}
            label={<span className="min-w-0 flex-1 truncate">{name}</span>}
          />
        ))}
      </NavigationMenuGroup>
      {isEvents && (canEvents || canCategories) && (
        <EventNavigation
          name={events}
          canEvents={canEvents}
          canPublicEvents={canPublicEvents}
          canCategories={canCategories}
        />
      )}
      {canStatistics && isIn(pathname, STATISTICS) && (
        <NavigationMenuGroup name={statistics}>
          <NavigationMenuLinkItem
            to={`${STATISTICS}/counts`}
            name={t('tourist-counts', 'Tourist counts')}
            icon={IconUsers}
          />
          <NavigationMenuLinkItem
            to={`${STATISTICS}/countries`}
            name={t('countries', 'Countries')}
            icon={IconWorld}
          />
        </NavigationMenuGroup>
      )}
    </>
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
  const { pathname } = useLocation();
  const labels = useRegistrationTypeLabels();
  const [open, setOpen] = useState(true);
  const Icon = CONTACT_GROUP_ICONS[contactType];

  const ids = REGISTRATION_MEMBERSHIP_TYPE_IDS[contactType].toSorted(
    (first, second) => TYPE_ORDER.indexOf(first) - TYPE_ORDER.indexOf(second),
  );

  return (
    <Sidebar.MenuItem>
      <Sidebar.MenuButton aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <Icon className="text-accent-foreground" />
        <span className="min-w-0 flex-1 truncate">
          {contactType === 'company'
            ? t('organizations', 'Organizations')
            : t('individuals', 'Individuals')}
        </span>
        <IconChevronDown
          className={cn('size-4 text-muted-foreground transition-transform', !open && '-rotate-90')}
        />
      </Sidebar.MenuButton>
      {open && (
        <Sidebar.Sub>
          {ids.map((id) => {
            const to = `${CONTACT_LIST_PATHS[contactType]}/${id}`;

            return (
              <Sidebar.SubItem key={id}>
                <Sidebar.SubButton render={<Link to={to} />} isActive={isIn(pathname, to)}>
                  <span className="flex min-w-0 flex-1">
                    <TextOverflowTooltip value={labels[id]} />
                  </span>
                  {summary && (
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {applicationCount(summary, id)}
                    </span>
                  )}
                </Sidebar.SubButton>
              </Sidebar.SubItem>
            );
          })}
        </Sidebar.Sub>
      )}
    </Sidebar.MenuItem>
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
