# ui

The Module Federation remote `mto_ui`. web loads `./config` (`CONFIG`)
and renders `./mto` (the `Mto` export) under `/mto/*`.

- `rsbuild.config.ts` declares web's shared singletons with `import: false`,
  reading the list from `erxes-ui/federation`, so it follows the installed
  erxes-ui. A missing name bundles a second copy and breaks at runtime.
- A feature is a folder in `src/modules` (`src/modules/branches`); what features
  share sits in `src`, such as `src/orpc.ts`. A folder's own
  files import as `./`; anything else as `@/<feature>/…` (`src/modules`) or
  `~/…` (`src`), set in `tsconfig.json` and `rsbuild.config.ts`. Lint refuses `../`.
- Build pages from `erxes-ui` components and its root export. The host provides
  React, the router, the query client and erxes-ui, and web's stylesheet styles
  erxes-ui's components.
- Read `node_modules/erxes-ui/CATALOG.md` before writing a component, hook or
  helper. It lists every erxes-ui export with what it is for, and the core screen
  each kind of page copies.
- Any Tailwind class works, on erxes-ui's tokens (`bg-muted`, `text-sm`,
  `md:grid-cols-2`). `src/styles.css` builds the plugin's own utilities, and
  `src/Mto.tsx` passes them to `addPluginStyles`, which adds only the
  classes web's stylesheet lacks. erxes-ui's design rules hold here too (its
  `AGENTS.md`, enforced by `vp run check`): no inline styles or raw colours.
- Charts: add `recharts` to the plugin and draw the chart with it, inside
  erxes-ui's `ChartContainer`: `<BarChart responsive data={rows}>` fills the
  container and follows its size, with no wrapper or fixed size. Its `Tooltip`
  and `Legend` take erxes-ui's `ChartTooltipContent` and `ChartLegendContent`
  as `content`.
- The plugin's API goes through `src/orpc.ts`:
  `useQuery(orpc.branches.list.queryOptions(...))`,
  `useMutation(orpc.branches.create.mutationOptions(...))`. Types come from
  `api/src/router.ts`; after a mutation, invalidate `orpc.<group>.key()`. Its query
  keys start with the plugin's name, because every plugin shares web's query cache:
  without it, two plugins' `me` procedures answer each other. A key written by hand
  starts with `PLUGIN` too.
- Core's API goes through `orpc` from `@erxes/core-contract/client`, the client
  web uses, with the member's own session; import it as `core` beside the
  plugin's `orpc`: `useQuery(core.users.get.queryOptions({ input: { id } }))`.
  It shares web's query cache, and the member needs the core permission the
  procedure asks for (`team.view` for team members).
- Members: `SelectMember.Field`, `SelectMember.InlineCell`, `MemberInline` and
  `useMembersById` from erxes-ui, given `members={memberQueries}` from
  `@erxes/core-contract/client`. `src/modules/contacts/ContactsPage.tsx` has a member filter
  and an "Added by" column. erxes-ui's `EntityPicker` is the searchable list
  under them, for a picker of the plugin's own records.
- Pages look and behave like core's: follow the `ui-patterns` skill.
- `/mto/settings` contains instance ID, executive director selection and
  registration fees. `/mto/settings/forms/:type` (`src/modules/settings/forms`) lists a
  registration form's questions by tab and group, as core's Properties: staff rename,
  require, hide and add questions, drag a tab's groups by their handles and order a
  group's questions in its Layout sheet. The staff editor applies the saved changes in
  `registrationSections`; General, the public profile and repeat rows stay fixed.
  Organization registrations are available on the typed
  Companies lists, and individual registrations on the typed Customers lists.
  Staff with registration access can open a linked application from a contact
  row or start a form prefilled from that contact. The overview links to those
  lists, and the registration archive and full record page remain under
  `/mto/registrations`. The wide editor shows the applicable form sections and
  decision, payment, hold, and attachment controls. Staff can edit answers before
  admin approval and maintain the organization's public profile after approval.
  Answer groups use erxes-ui `InfoCard` with labels above the controls.
  A question's `showWhen` or `hideWhen` in the API's
  `api/src/modules/registration/forms/catalogue.json` (imported as `@mto/api/forms/*`)
  decides whether it is asked,
  and a group with no question to show is left out. An organization's public profile
  is the last section.
  The erxes-ui section tabs use a numbered desktop rail and scroll horizontally on
  phones. The registration sheet stays outside Core's responsive layout so its
  draft and selected section survive viewport changes.
  Typed registration lists keep their own column settings. Name and Date show
  the linked registration's display name and creation time. Organization lists
  call Name "Legal entity name" and follow the MTO order: legal entity name, brand
  name, status, payment, date, valid until, email, phone, then Bundle Name and
  Domain. Bulk archive acts on the linked applications.
  `/mto/registrations?membershipTypeId=…` opens the typed registration list.
  The Status cell offers Active, Expired, Missing materials, Pending and
  Suspended for members who can manage registrations. The Payment cell shows
  the recorded result. Approval and payment actions are in the General section.
  `/mto/membership-statistics` reports members, payments and branches by year; a
  branch record's Membership tab shows that branch's figures from the same API.
- `/mto/settings/branch-managers` invites each branch's manager: core's `users.invite` with the
  custom role that holds the manifest's `branch_manager` set (made or extended with
  `roles.create` or `roles.update` when missing), then `branches.addManager`. A taken email adds
  that team member without changing their role. `/mto/my-branch` shows a manager without
  `mto.registration.view` their branches' membership report, members and event statistics.
  With `mto.branch.manage_own` a manager edits their own branches' contacts and website profile
  in the branch panel; name, kind, eligibility and managers stay staff-only. The branch Activity
  tab asks the API (`/api/timelines/access`) instead of a permission, so managers see their own.
- Statistics tables are `TableSection` (`membershipStatistics/membershipTables.tsx`): erxes-ui's
  `RecordTable`, its columns moved, hidden and resized per table `id`, the total as the last row.
  The membership report filters by a start and an end day (`reportFrom`, `reportTo`), each
  picked on a calendar.
- `/mto/private-events` lists the branch members events, which `/mto/events` leaves out. A
  private event's panel lists its collaborating members, and each opens that member's
  application. Only event reviewers get the Status control in the event form and list.
- Lists have the old erxes toolbar, as on mto.erxes.io (`src/components/ListFilterBar.tsx`):
  a labelled Filter button, the filters as chips, "N records found" (led by the unfiltered
  total when the list passes `overallCount`, as registrations do), and the list's own
  controls (an export) at the right. It takes the list's fields (`text`, `number`, `date`,
  `boolean`, `select`, and `member` with `members={memberQueries}`) and keeps erxes-ui's
  `ListFilter` address: the rules in `advanced`, the search in `searchValue`.
  `useListFilterParams()` hands them to the list's query, and the API
  applies them with `@erxes/plugin-sdk/filter`'s `compileFilter`, core's own compiler, on a map
  of the same paths to columns (`FILTER_FIELDS` in `api/src/modules/branches/branches.ts`). No search boxes, toggle
  tabs or pickers in a row above the table. Another display (board, cards, a chart) is an
  entry in erxes-ui's `DisplayMenu`, the list's own as a `TListDisplayOption`, read back with
  `useListDisplay`. Lists have no saved views.
- Records open in core's side panel, like a customer: core draws the panel and
  `CONFIG.recordTypes` (`src/config.tsx`) fills its slots, the branch's `Title`,
  `Detail` and `New` (`src/modules/branches/BranchPanel.tsx`). `useOpenRecord()`
  opens them, and `/mto/branches/:id` renders erxes-ui's `RecordPage` for the expanded
  record; its `listPath` is the list a deleted or closed record goes back to, when
  that isn't the plugin's first page. A plugin's records of other records' customers are `relationTabs`
  (the `ui-patterns` skill). A settings page is a route of the plugin's
  (`/mto/settings/<page>`) that `CONFIG.settings` lists (`{ path, label, icon }`),
  drawn in the plugin's own layout and opened from an `AppLayoutFooterLink` in the
  plugin sidebar's `footer`; a plugin with several pages lists them in its own
  settings. Core's settings show one link per plugin, to its first page. Custom fields
  on a record type are its `properties` (`type: 'mto.branch'`, `values(id)`,
  `save(id, patch)`): core keeps the fields and draws the Properties tab and their
  settings page, `/settings/properties/mto.branch`, which the plugin's own settings
  link when it has any; the API keeps the values in a jsonb column and checks a patch
  with core's `fields.check` before saving. Tiles for core's
  home dashboard are `CONFIG.dashboardWidgets`: `name`, `title`, `icon`, `preview`,
  `size` and a `lazy` `component`, which core draws as the tile's body under the
  title. A tile or list that leads to one part of a record opens it on that tab:
  `useOpenRecord().open({ contentType, contentId, tab: 'leave' })`. Forms are core's
  `PanelFormRow` rows with Cancel and Save at the bottom; nothing saves until
  Save. Dialogs are for confirmations, not forms.
- Something that must outlive a page, such as a softphone during a call, is
  `CONFIG.floatingWidget`: one component core mounts once on every page and keeps
  across navigation, in the bottom-right corner above the page. Load it lazily,
  like the slots.
- Text uses `t(key, 'English default')` from `react-i18next`. Core shows the config's words (the
  app's name, tab labels, section and widget titles) in the member's language by looking them up in the
  plugin's namespace, its `name`, with the English as the key. Add them from `src/config.tsx`
  with react-i18next's getI18n and i18next's addResourceBundle, so they are there before core
  draws them.
- To pick a segment (a shared customer or company view), list
  `orpc.views.list({ recordType: 'customer' })` and offer only the ones with
  `shared: true`: the member's own views are in the answer too, and the API's
  `views.matches` refuses them. The fields the manifest declares need no UI:
  core shows them on records, in columns and in the filter.
- Development: `pnpm dev:ui` serves `http://localhost:3099/remoteEntry.js`;
  web loads it from the manifest's `UI_ENTRY_URL` or from its own
  `PUBLIC_PLUGINS=mto_ui@http://localhost:3099/remoteEntry.js`.
