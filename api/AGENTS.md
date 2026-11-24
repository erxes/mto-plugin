# api

Node 26 runs the TypeScript directly; imports carry `.ts` and `#/` is `src/`.

- `src/main.ts` starts in this order: migrations, `core.registerManifest(manifest)`,
  then the server. Core installs the plugin itself in development
  (`PLUGINS_AUTO_INSTALL`).
- `src/core.ts` holds the core client and permissions. `src/manifest.ts`
  declares plugin features. Every permission, event and kind in the manifest
  starts with `mto.`. A new scope waits for the
  owner's approval, so ask for one only when a procedure needs it. Owners and
  admins hold every permission; a permission set with `defaultRoles: ['member']`
  is what members get on install, and owners change it from there.
- `src/server.ts` verifies the session token, or another plugin's call token
  (`verifyPluginCall`), on `/api/rpc/*` and `/api/v1/*` and hands procedures
  `context.member` (`PluginMember`: `orgId`, `userId`, `can()`, `canChange()`).
  A plugin call's `userId` is `plugin:<name>` and its permissions are the reads
  the owner approved, so `reads(...)` serves it unchanged.
- The public website reads `/core/v1/plugins/mto/public/<orgId>/website/*`.
  Core passes the organisation in a token checked by `verifyPublicCall`.
  `src/modules/website` queries that organisation through `withOrg`, selects
  public fields, and signs only images already attached to those records.
  The website can refresh an image through `/website/assets/{kind}/{id}` under
  the same Core public path. `/website/branches` accepts a membership type
  filter for registration forms. `/website/registration-fees` exposes the
  tenant's public fee keys and amounts in whole MNT.
  `/website/registration-counts` returns the total number of MTO-linked
  registrations and counts by membership type ID.
  `/website/members` and `/website/member/{membershipTypeId}/{id}` expose
  allowlisted profiles for active organization memberships with both
  approvals, settled payment, a current term, and an enabled profile.
  `/website/member-image/{id}/{slot}` resolves only explicitly selected public
  profile images for an eligible membership. Core media must belong to that
  application and be a supported raster image.
  Branch rows expose a nullable `websiteProfile` with public branding, dates,
  social links, and document reference URLs. Existing branch IDs and membership
  links are independent of the website profile. The public branch endpoint
  resolves attached Core raster images and PDFs within the branch organisation.
  `/website/cms/{kind}` lists published CMS snapshots by section (`main` or
  `faq`) and kind (`categories`, `posts`, or `field-groups`). The public
  website can filter by source ID or slug. Imports run locally.
  `/website/cms-assets/{section}/{postId}/{fileId}` resolves a Core download
  URL only when the published post lists the file as a migrated attachment.
  Approve `files:read` for Core uploads. If browsers reach Core at a different
  address from the plugin, set `CORE_PUBLIC_URL` to its browser-facing address.
- The public site calls `/api/customer/registration` with the signed-in MTO
  account's opaque bearer. Routes under `/api/customer/account` issue and revoke
  those sessions. Signup and password reset require a fresh verified Core
  customer session. MTO stores password and session hashes. Each account has
  one registration. A successful start adds the Core company or customer to
  the matching MTO staff list. Company retries match the registration ID in
  Core's source details. `PATCH` records the answers and up to three branches,
  with the first branch on the staff record.
  `POST /api/customer/registration/files` accepts file bytes for the account's
  draft, with `Content-Type` and a URI-encoded `x-mto-filename` header. Core
  stores those private files through `files:write`. Signed-in event listing and
  image access use the same account session. Members need an approved, paid
  application with a valid term. Branch events also require the matching branch.
- The staff `registrations` procedures handle admin and executive director
  decisions, joining fees, payment, renewal, hold, and archive. Staff can submit
  an application for an existing MTO contact without linking a website account
  and correct submitted answers before admin approval. After approval staff can
  maintain the organization’s public profile through the separate profile
  procedure. Staff uploads are staged against the caller and target. A valid save
  claims them, and the cleanup job removes expired unclaimed files. Automatic joining and
  annual renewal invoices use Core payment jobs for website accounts. Core payment
  events settle matching invoices in the organization's review transaction.
  Contact removal and merge archive affected applications before detaching
  their Core links. Only owners can assign executive directors in MTO settings.
  Registration access returns the configured fee keys and amounts for section controls.
  Contact lists expose linked registration fields and application-status filtering
  to members with `mto.registration.view`. The linked-only registration summary
  counts current applications under their contacts' membership types.
  `registrations.setStatus` gives authorized staff the Active, Expired, Missing
  materials, Pending, and Suspended choices from the MTO status menu. Pending
  clears review decisions while preserving payments, invoices, and the term.
  Active and Expired are recorded separately from approvals and payment facts.
  Expired also suspends eligibility for member listings and events until a
  successful renewal or another staff status change. The registration lists
  expose and filter the five choices separately from workflow status.
- Branch editors can assign team members and configure accepted membership
  types. `mto.event.branch_manage` scopes event access to assigned branches.
  Publishing and rejection require `mto.event.review`.
- To read another plugin's API, name it in the manifest's `pluginReads`
  (`{ plugin, permissions, reason }`, the owner approves it) and call
  `core.fetchPlugin(orgId, plugin, '/v1/...')`, outside `context.tx`.
- `src/orpc.ts`: build every procedure on `reads(action)` or `writes(action)`.
  Both check the permission and run the handler in `withOrg(member.orgId)`, so
  row-level security shows `context.tx` one organisation's rows. Queries carry
  no org filter; only an insert sets `orgId`, from `context.member`.
- Call core (`core.forOrg(orgId)...`) outside `context.tx`; a failed core call
  must not roll back the plugin's own change.
- What happens to a record is an event: publish it with core's core_publish_event SQL function
  in `context.tx`, so it commits with the change, with a `summary`,
  a flat payload, `entityType` (a type in the manifest's `timelines`) and
  `entityId`. It appears on the record's Activity tab, and on the customer's or
  company's too when it names `subjectType` and `subjectId`. A retried event
  adds nothing. `activities.create` is for entries that are not events. Tests
  run on core's own `core_publish_event` (`src/test/core-calls.sql`): assert an
  event by reading `core_events` in `withOrg`, and an audit entry in `core_audit_logs`.
- Background work is a job in `src/jobs.ts`, which the manifest declares
  (`jobs`, with an optional `cron` in UTC, `onInstall` and `retry`). Queue one inside the
  change that needs it, `enqueueJob(context.tx, { orgId, name, payload })` from
  `@erxes/plugin-sdk`, so it exists only if the change commits. Core POSTs it
  to `/api/jobs/<name>`, which `src/server.ts` checks with `verifyCoreJob`, and
  retries until it answers 2xx. A job may run twice: key its effect by `jobId`.
- An automation action is an entry in the manifest's `actions`; core POSTs
  each run to `/api/automations/actions/<type>`, checked with `verifyCoreCall`.
  A field that picks one of the plugin's records is
  `{ key: 'pipelineId', label: 'Pipeline', type: 'plugin_record', recordType: 'pipeline' }`,
  and `dependsOn: 'pipelineId'` on another narrows it to that pipeline's. Web
  fills the list from `GET /api/automations/records/<recordType>?parent=<value>`,
  sent with the member's session token like `/api/rpc/*`; answer
  `[{ value, label }]` with the records that member may see. Never ask a member
  to type an id; `multiple: true` takes a list. Name what the action answers in `outputs`
  (`[{ key: 'dealId', label: 'Deal', type: 'text', recordType: 'deal' }]`), and for each
  event the record it is about (`record: 'Order'`) and what its payload holds in `fields`:
  "Insert data" lists them as "The order", and a `recordType` puts the value in that
  type's pickers ("Order created: Order"). `core.registerManifest` answers `warnings`
  for what is missing; `src/main.ts` logs them.
- A fact the plugin computes about a customer or company (total spent, last
  order) is a field in the manifest's `fields` (`code`, `contentType`, `label`,
  `type`: number, date, text, select or multiselect). Core shows it read-only
  and members filter and save views by it; `filterable: false` keeps it a
  column and sort key only, when a relation filters by the same records. Write values with
  `core.forOrg(orgId).fields.setPluginValues({ contentType, values })` (scope
  `fields:write`, up to 500, `value: null` clears) after the change commits; it
  adds nothing to the timeline and sends no event. Members see the fields only
  while the plugin has `fields:write` there, so fill the values that existed
  before in a job with `onInstall: true`: core runs it once when an
  organisation installs the plugin or approves its new scopes.
- Records that belong to customers or companies (deals, orders, tickets) are a
  relation in the manifest's `relations` (`key`, `contentType`, `label`,
  `view`, `permission?`, `fields`: `key`, `label`, `type` text, number, date,
  boolean, select, member or product, `options`, `array`, `money`, and
  `measures`: which of `sum`, `avg`, `min`, `max` the filter lists for a
  number or date field, all when absent). Members then filter
  contacts by them, live, with no values to sync: "Deals: count ≥ 3 where
  Stage is Won", "Deals: Amount (total) > 1,000,000", "Deals: Closed (latest)
  more than 60 days ago". Keep a view `<plugin>_*` in a migration, owned by the
  plugin's role, with `record_id` (the customer's or company's id) and one
  column per field, and grant it:
  `GRANT SELECT ON sales_customer_deals TO erxes_core_reader;`. It reads the
  plugin's tables as their owner, so their row level security keeps it to the
  organisation. Index what it joins on (`org_id`, the customer id).
- A segment (a price list's audience, a campaign's) is a shared view members
  build in core. Store its id; `views.list({ recordType })` lists the shared
  ones and `views.matches({ viewId, recordIds })` says which records it
  matches now (scope `views:read`, up to 500 ids).
- Members import the plugin's records from CSV or Excel and export them through
  core's import and export, at Contacts › Settings › Import & export
  (`/contacts/settings/import-export`). Declare each record type in the
  manifest's `transfer` (`type: 'mto:<record>'`, `label`, `columns`, and
  `exportPermission` and `importPermission` from its `permissions`). Core keeps
  the file, the mapping, the check and the jobs, and asks the API: POST
  `/api/transfer/export` wants up to `limit` rows after `cursor`, answered
  `{ rows, cursor }` (rows keyed by column, cursor null on the last page);
  POST `/api/transfer/import` sends `rows` of `{ rowNumber, values }`, answered
  `{ rows: [{ rowNumber, action, recordId?, error? }] }`, changing nothing when
  `dryRun`. Check each with `verifyCoreTransfer` and answer as its `userId` may
  see and change. A retried batch keeps its `requestId`: write it once.
- Tests: `vite-plus/test`, run with `call(procedure, input, { context: { member } })`.
  `src/test/setup.ts` gives each file its own database, owned by a role without
  BYPASSRLS, so row-level security is real in tests.
