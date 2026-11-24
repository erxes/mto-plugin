import {
  IconBriefcase,
  IconCalendarEvent,
  IconCategory,
  IconClipboardList,
  IconChartBar,
  IconChevronRight,
  IconHeartHandshake,
  IconSitemap,
  IconUsers,
  IconWorld,
} from '@tabler/icons-react';
import { Collapsible, NavigationMenuLinkItem, Sidebar, TextOverflowTooltip } from 'erxes-ui';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  CONTACT_LIST_PATHS,
  type ContactType,
  REGISTRATION_MEMBERSHIP_TYPE_IDS,
  useContactText,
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
const CHEVRON = 'shrink-0 transition-transform in-data-panel-open:rotate-90';
const STATISTICS = `/${PLUGIN}/tourist-statistics`;
const EVENTS = `/${PLUGIN}/events`;
const CATEGORIES = `/${PLUGIN}/categories`;

const isIn = (pathname: string, section: string) =>
  pathname === section || pathname.startsWith(`${section}/`);

const NavigationMenuGroup = ({ name, children }: { name: string; children: ReactNode }) => (
  <Collapsible defaultOpen>
    <Sidebar.Group variant="compact">
      <Sidebar.GroupLabel>
        <Collapsible.Trigger className="w-full text-left">
          <span className="flex items-center gap-2 uppercase">
            <IconChevronRight aria-hidden className={`size-3.5 ${CHEVRON}`} />
            {name}
          </span>
        </Collapsible.Trigger>
      </Sidebar.GroupLabel>
      <Collapsible.Panel>
        <Sidebar.GroupContent className="mt-2">
          <Sidebar.Menu>{children}</Sidebar.Menu>
        </Sidebar.GroupContent>
      </Collapsible.Panel>
    </Sidebar.Group>
  </Collapsible>
);

const RegistrationItem = ({
  contactType,
  applications,
}: {
  contactType: ContactType;
  applications: ApplicationSummaryRow[] | undefined;
}) => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const labels = useRegistrationTypeLabels();
  const { title } = useContactText(contactType);
  const to = CONTACT_LIST_PATHS[contactType];
  const types = REGISTRATION_MEMBERSHIP_TYPE_IDS[contactType];
  const isActive = isIn(pathname, to);
  const [open, setOpen] = useState(isActive);
  const [wasActive, setWasActive] = useState(isActive);

  if (wasActive !== isActive) {
    setWasActive(isActive);

    if (isActive) setOpen(true);
  }

  const onOpenChange = (next: boolean) => {
    setOpen(!isActive || next);

    if (!isActive) void navigate(`${to}/${types[0]}`);
  };

  return (
    <Sidebar.MenuItem>
      <Collapsible open={open} onOpenChange={onOpenChange}>
        <Collapsible.Trigger render={<Sidebar.MenuButton isActive={isActive} size="lg" />}>
          <span className="min-w-0 flex-1 font-semibold">
            <TextOverflowTooltip value={title} />
          </span>
          <IconChevronRight aria-hidden className={CHEVRON} />
        </Collapsible.Trigger>
        <Collapsible.Panel keepMounted>
          <Sidebar.Sub>
            {types.map((id) => {
              const path = `${to}/${id}`;
              const selected = isIn(pathname, path);

              return (
                <Sidebar.SubItem key={id}>
                  <Sidebar.SubButton
                    aria-current={selected ? 'page' : undefined}
                    isActive={selected}
                    render={<Link to={path} />}
                  >
                    <span className="min-w-0 flex-1">
                      <TextOverflowTooltip value={labels[id]} />
                    </span>
                    {applications && (
                      <span className="shrink-0 tabular-nums text-muted-foreground">
                        {applicationCount(applications, id)}
                      </span>
                    )}
                  </Sidebar.SubButton>
                </Sidebar.SubItem>
              );
            })}
          </Sidebar.Sub>
        </Collapsible.Panel>
      </Collapsible>
    </Sidebar.MenuItem>
  );
};

const EventNavigation = ({
  name,
  canEvents,
  canCategories,
}: {
  name: string;
  canEvents: boolean;
  canCategories: boolean;
}) => {
  const { t } = useTranslation('mto');

  return (
    <NavigationMenuGroup name={name}>
      {canEvents && <NavigationMenuLinkItem to={EVENTS} name={name} icon={IconCalendarEvent} />}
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

const ContentNavigation = ({ hasRegistrations }: { hasRegistrations: boolean }) => {
  const { t } = useTranslation('mto');
  const { pathname } = useLocation();
  const can = useMtoCan();
  const isEvents = isIn(pathname, EVENTS) || isIn(pathname, CATEGORIES);
  const canEvents = can('event.view') || can('event.branch_manage');
  const canCategories = can('category.view');
  const canStatistics = can('tourist_statistics.view');
  const events = t('events', 'Events');
  const statistics = t('tourist-statistics', 'Tourist statistics');

  const links = [
    {
      to: `/${PLUGIN}/branches`,
      name: t('branches', 'Branch associations'),
      icon: IconSitemap,
      visible: can('branch.view'),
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
    { to: STATISTICS, name: statistics, icon: IconChartBar, visible: canStatistics },
    {
      to: canEvents ? EVENTS : CATEGORIES,
      name: events,
      icon: IconCalendarEvent,
      isActive: isEvents,
      visible: canEvents || canCategories,
    },
  ].filter((link) => link.visible);

  if (!links.length) return null;

  return (
    <>
      {hasRegistrations && <Sidebar.Separator />}
      <NavigationMenuGroup name={t('content', 'Content')}>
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
        <EventNavigation name={events} canEvents={canEvents} canCategories={canCategories} />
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

export const MtoSidebar = () => {
  const { t } = useTranslation('mto');
  const can = useMtoCan();
  const registrations = CONTACT_TYPES.filter((contactType) => can(`${contactType}.view`));
  const canViewApplications = can('registration.view');

  const summary = useApplicationSummary({
    linkedOnly: true,
    enabled: canViewApplications && registrations.length > 0,
  });

  return (
    <>
      {(registrations.length > 0 || canViewApplications) && (
        <NavigationMenuGroup name={t('registrations', 'Registrations')}>
          {canViewApplications && (
            <>
              <NavigationMenuLinkItem
                to="/mto/registrations/overview"
                name={t('application.overview', 'Registration overview')}
                icon={IconChartBar}
              />
              <NavigationMenuLinkItem
                to="/mto/registrations/archived"
                name={t('application.archived-title', 'Archived applications')}
                icon={IconClipboardList}
              />
            </>
          )}
          {registrations.map((contactType) => (
            <RegistrationItem
              key={contactType}
              contactType={contactType}
              applications={canViewApplications ? summary.data : undefined}
            />
          ))}
        </NavigationMenuGroup>
      )}
      <ContentNavigation hasRegistrations={registrations.length > 0 || canViewApplications} />
    </>
  );
};
