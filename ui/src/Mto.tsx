import {
  IconArrowLeft,
  IconForms,
  IconLock,
  IconSettings,
  IconUserShield,
} from '@tabler/icons-react';
import {
  AppLayout,
  AppLayoutFooterLink,
  addPluginStyles,
  cn,
  Empty,
  NavigationMenuLinkItem,
  RecordPage,
  Sidebar,
  Spinner,
} from 'erxes-ui';
import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Link,
  matchRoutes,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { ContactsPage } from '@/contacts/ContactsPage.tsx';
import { CONTACT_RECORD_TYPES, REGISTRATION_MEMBERSHIP_TYPE_IDS } from '@/contacts/useContacts.ts';
import {
  canonicalRegistrationQueue,
  registrationQueueType,
} from '@/registrationReview/queueLinks.ts';
import { RegistrationEditor } from '@/registrationReview/RegistrationEditor.tsx';
import { APPLICATION_TYPE } from '@/registrationReview/types.ts';
import { BRANCH_MANAGERS_PATH, FORMS_PATH, SETTINGS_PATH } from '@/settings/forms/constants.ts';
import { useMtoCan } from '~/hooks/useMtoCan.ts';
import { contentRoutes } from '~/layout/contentRoutes.tsx';
import { MtoSidebar } from '~/layout/Sidebar.tsx';
import { PLUGIN } from '~/orpc.ts';
import css from './styles.css?inline';

addPluginStyles(PLUGIN, css);

const REGISTRATION_ROUTES = (
  [
    { path: 'companies', contactType: 'company' },
    { path: 'customers', contactType: 'customer' },
  ] as const
).map(({ path, contactType }) => ({
  path,
  contactType,
  lists: [
    { path, contactType, membershipTypeId: undefined },
    ...REGISTRATION_MEMBERSHIP_TYPE_IDS[contactType].map((membershipTypeId) => ({
      path: `${path}/${membershipTypeId}`,
      contactType,
      membershipTypeId,
    })),
  ],
}));

const MtoSettingsPage = lazy(async () => ({
  default: (await import('@/settings/MtoSettingsPage.tsx')).MtoSettingsPage,
}));

const BranchManagersSettings = lazy(async () => ({
  default: (await import('@/settings/BranchManagersSettings.tsx')).BranchManagersSettings,
}));

const FormsSettingsRoutes = lazy(async () => ({
  default: (await import('@/settings/forms/FormsSettingsRoutes.tsx')).FormsSettingsRoutes,
}));

const reviewPages = () => import('@/registrationReview/RegistrationReviewPage.tsx');

const RegistrationReviewPage = lazy(async () => ({
  default: (await reviewPages()).RegistrationReviewPage,
}));

const RegistrationOverview = lazy(async () => ({
  default: (await reviewPages()).RegistrationOverview,
}));

const REGISTRATION_REVIEW_ROUTES = [
  { path: 'registrations', kind: 'list', element: <RegistrationReviewPage /> },
  { path: 'registrations/overview', kind: 'overview', element: <RegistrationOverview /> },
  { path: 'registrations/archived', kind: 'archive', element: <RegistrationReviewPage archived /> },
] as const;

const editorRoutes = [
  ...REGISTRATION_REVIEW_ROUTES,
  ...REGISTRATION_ROUTES.flatMap(({ lists }) => lists),
];

const MtoRegistrationEditor = () => {
  const can = useMtoCan();
  const { pathname } = useLocation();
  const [parameters] = useSearchParams();

  if (!can('registration.view') || !parameters.get('application')) return null;

  const route = matchRoutes(editorRoutes, pathname, `/${PLUGIN}`)?.at(-1)?.route;

  if (!route) return null;

  if ('contactType' in route)
    return can(`${route.contactType}.view`) ? (
      <RegistrationEditor
        key={route.path}
        contactType={route.contactType}
        membershipTypeId={route.membershipTypeId}
      />
    ) : null;

  const queue = route.kind !== 'overview';

  if (queue && canonicalRegistrationQueue(parameters, route.kind === 'archive')) return null;

  return (
    <RegistrationEditor
      key={route.path}
      membershipTypeId={queue ? registrationQueueType(parameters) : undefined}
    />
  );
};

const ExpandedRecord = ({ contentType, path }: { contentType: string; path: string }) => (
  <RecordPage
    contentType={contentType}
    contentId={useParams().id ?? ''}
    listPath={`/${PLUGIN}/${path}`}
  />
);

const NoAccessPage = () => {
  const { t } = useTranslation('common', { keyPrefix: 'no-access' });

  return (
    <Empty>
      <Empty.Header>
        <Empty.Media variant="icon">
          <IconLock aria-hidden />
        </Empty.Media>
        <Empty.Title>{t('title', 'Access Denied')}</Empty.Title>
        <Empty.Description>
          {t(
            'description',
            "You don't have permission to access this page. Contact your administrator to request access.",
          )}
        </Empty.Description>
      </Empty.Header>
    </Empty>
  );
};

const canVisit = (can: ReturnType<typeof useMtoCan>, permission: string | readonly string[]) =>
  typeof permission === 'string' ? can(permission) : permission.some(can);

const MtoRouteGuard = ({ permission }: { permission: string | readonly string[] }) =>
  canVisit(useMtoCan(), permission) ? <Outlet /> : <NoAccessPage />;

const MtoIndex = () => {
  const can = useMtoCan();

  const first =
    (can('registration.view') ? { path: 'registrations' } : undefined) ??
    REGISTRATION_ROUTES.find(({ contactType }) => can(`${contactType}.view`)) ??
    contentRoutes.find(({ permission }) => canVisit(can, permission)) ??
    (can('settings.view') ? { path: 'settings' } : undefined);

  return first ? <Navigate to={`/${PLUGIN}/${first.path}`} replace /> : <NoAccessPage />;
};

/** The page module web renders under `/mto/*` (loaded as `mto_ui/mto`). */
const SettingsNavigation = () => {
  const { t } = useTranslation('mto');
  const { pathname } = useLocation();
  const general = pathname.replace(/\/$/, '') === SETTINGS_PATH;

  return (
    <Sidebar.Group>
      <Sidebar.GroupContent>
        <Sidebar.Menu>
          <Sidebar.MenuItem>
            <Sidebar.MenuButton
              isActive={general}
              aria-current={general ? 'page' : undefined}
              render={<Link to={SETTINGS_PATH} />}
            >
              <IconSettings
                className={cn('text-accent-foreground', general && 'text-primary-text')}
              />
              <span className="min-w-0 flex-1 truncate capitalize">
                {t('settings.general', 'General')}
              </span>
            </Sidebar.MenuButton>
          </Sidebar.MenuItem>
          <NavigationMenuLinkItem
            to={FORMS_PATH}
            name={t('settings.forms.title', 'Registration forms')}
            icon={IconForms}
          />
          <NavigationMenuLinkItem
            to={BRANCH_MANAGERS_PATH}
            name={t('settings.branch-managers.title', 'Branch managers')}
            icon={IconUserShield}
          />
        </Sidebar.Menu>
      </Sidebar.GroupContent>
    </Sidebar.Group>
  );
};

const MtoRoutes = () => (
  <Routes>
    <Route index element={<MtoIndex />} />
    <Route element={<MtoRouteGuard permission="settings.view" />}>
      <Route path="settings" element={<MtoSettingsPage />} />
      <Route path="settings/forms/*" element={<FormsSettingsRoutes />} />
      <Route path="settings/branch-managers" element={<BranchManagersSettings />} />
    </Route>
    <Route element={<MtoRouteGuard permission="registration.view" />}>
      {REGISTRATION_REVIEW_ROUTES.map(({ path, element }) => (
        <Route key={path} path={path} element={element} />
      ))}
      <Route
        path="registrations/:id"
        element={<ExpandedRecord contentType={APPLICATION_TYPE} path="registrations" />}
      />
    </Route>
    {REGISTRATION_ROUTES.map(({ path, contactType, lists }) => (
      <Route key={path} element={<MtoRouteGuard permission={`${contactType}.view`} />}>
        {lists.map(({ path: listPath, membershipTypeId }) => (
          <Route
            key={listPath}
            path={listPath}
            element={
              <ContactsPage
                key={listPath}
                contactType={contactType}
                membershipTypeId={membershipTypeId}
              />
            }
          />
        ))}
        <Route
          path={`${path}/:id`}
          element={<ExpandedRecord contentType={CONTACT_RECORD_TYPES[contactType]} path={path} />}
        />
      </Route>
    ))}
    {contentRoutes.map(({ path, Page, contentType, permission }) => (
      <Route key={path} element={<MtoRouteGuard permission={permission} />}>
        <Route path={path} element={<Page />} />
        {contentType && (
          <Route
            path={`${path}/:id`}
            element={<ExpandedRecord contentType={contentType} path={path} />}
          />
        )}
      </Route>
    ))}
    <Route path="*" element={<MtoIndex />} />
  </Routes>
);

export const Mto = () => {
  const { t } = useTranslation('mto');
  const { pathname } = useLocation();
  const can = useMtoCan();
  const settings = pathname === '/mto/settings' || pathname.startsWith('/mto/settings/');

  return (
    <>
      <AppLayout
        id={PLUGIN}
        title={settings ? t('settings.title', 'MTO settings') : 'MTO'}
        sidebar={settings ? <SettingsNavigation /> : <MtoSidebar />}
        footer={
          settings ? (
            <AppLayoutFooterLink
              to="/mto"
              name={t('settings.back', 'Back to MTO')}
              icon={IconArrowLeft}
            />
          ) : can('settings.view') ? (
            <AppLayoutFooterLink
              to="/mto/settings"
              name={t('settings.link', 'Settings')}
              icon={IconSettings}
            />
          ) : undefined
        }
      >
        <Suspense
          fallback={
            <div className="flex flex-1 items-center justify-center">
              <Spinner />
            </div>
          }
        >
          <MtoRoutes />
        </Suspense>
      </AppLayout>
      <MtoRegistrationEditor />
    </>
  );
};
