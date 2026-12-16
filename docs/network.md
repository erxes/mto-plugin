# Network protocol

How a member's PMS (hotels, camps) or TMS (tour operators, agents) sends MTO the tourists it
served, by month and country. The member's plugin runs in the member's own organisation; MTO reads
nothing there. The zod schemas are in `api/src/modules/ingest/protocol.ts`. The PMS and TMS keep a
copy: change all three together and bump the prefix when a change is not additive.

## Connection code

Staff press "Make code" beside a member company in MTO › Settings › PMS / TMS connections, or in
the company's panel (`companies.issueCode`). MTO shows the code once:

```
mto1_<base64url(JSON {"u": "<MTO API base URL>", "o": "<MTO org id>", "c": "<link id>"})>.<secret>
```

- `u` is `<PUBLIC_URL>/api`; the calls below go to `<u>/network/v1/...`.
- `o` and `c` find the link inside MTO's organisation, so row-level security stays on.
- `secret` is 32 random bytes, base64url. MTO keeps its SHA-256 only.
- A new code replaces the old one and forgets the organisation that used it.

The member pastes the code into the MTO integration of its PMS or TMS (Settings › Integrations),
which seals it in core's vault and sends it whole as the bearer token:

```
Authorization: Bearer mto1_<payload>.<secret>
```

A wrong, unknown or replaced code answers `401 {"code": "INVALID_CODE"}`.

## Calls

All bodies are JSON. Errors answer `{ "code": "...", "message": "..." }`.

| Call                          | Body                   | Answer                                                  |
| ----------------------------- | ---------------------- | ------------------------------------------------------- |
| `POST /network/v1/connect`    | `{ "member": Member }` | `200 { "network": NetworkInfo, "status": "connected" }` |
| `PUT /network/v1/stats`       | `Stats`                | `200 { "status", "rows" }`                              |
| `GET /network/v1/status`      | none                   | `200 { "network", "status", "lastSentAt" }`             |
| `POST /network/v1/disconnect` | none                   | `204`: the code stops working, the counts stay          |

- `Member` is `{ "source": "pms" | "tms", "sourceOrgId", "name" }`. The first `connect` ties the code
  to `sourceOrgId`; another organisation answers `403 WRONG_ORGANIZATION`.
- `NetworkInfo` is `{ "name": "MTO", "memberName": "<the member company's name in MTO>" }`.
- `status` is `issued` (code made, not used), `connected` or `disconnected`.
- `stats` before `connect` answers `409 NOT_CONNECTED`; a body that fails the schema
  `400 INVALID_STATS` (`INVALID_MEMBER` for `connect`) with `issues`; one that is not JSON
  `400 INVALID_JSON`; over 2 MB `413 TOO_LARGE`.

## Stats

```json
{
  "sentAt": "2026-12-02T08:00:00Z",
  "months": [{ "month": "2026-11", "countries": [{ "code": "CN", "name": "China", "count": 12 }] }]
}
```

- Each month listed replaces what MTO holds for that month; months not listed stay. Send the last
  13 months each time, so late check-ins and cancellations correct the counts.
- `code` is an ISO 3166-1 alpha-2 code or `''` when the system has only a free-text nationality;
  `name` is what the system holds. Rows with the same code, or the same name without a code, are
  added up.
- A snapshot older than the last one (`sentAt`) changes nothing and answers `rows: 0`.
- Limits: 60 months, 300 countries a month, counts up to 10,000,000.

What counts:

- PMS: each reservation checked in or out, in the month of its check-in date, counts
  `adults + children`, under the primary guest's nationality (else the booker's).
- TMS: each passenger of a confirmed, in-progress or completed booking, in the month its
  departure starts, under the passenger's nationality.
- No nationality counts under `{ "code": "", "name": "Unknown" }`.

## When a system sends

- `connect` and `stats` right after the code is saved.
- `stats` every hour when the counts changed since the last one sent.
- `disconnect` when the member removes the code.

## Provisioning (a workspace MTO makes on erxes.io)

Like erxes.education's centers (`education-network-plugin` docs/protocol.md, "Provisioning"):

1. A member company's owner, signed in on MTO's website, signs in with their erxes.io account
   (the partner API `POST /customers/auth/code`, `POST /customers/auth/verify`) and asks for a
   workspace. MTO calls the partner API `POST /organizations {name, subdomain, plugins: [code]}`,
   where `code` is the PMS or TMS plugin code MTO's settings give the company's membership type.
   The answer's `coreOrganizationId` becomes the link's `expectedOrgId`; MTO makes a new code for
   the link (sealed in core's vault) and queues `links.provision`.
2. `links.provision` calls the member's plugin, at the PMS or TMS API address in MTO's settings:

   ```
   POST <PMS or TMS API>/mto-in/v1/provision
   { "orgId": "<coreOrganizationId>", "code": "mto1_…", "member": { "name": "<company name>" } }
   ```

3. The PMS or TMS accepts it only when the code's `u` is in `MTO_URLS` (else
   `403 UNTRUSTED_MTO`, before any call), MTO answers `GET /network/v1/status` for that code with
   `expectedOrgId` equal to `orgId` (`401 INVALID_CODE` for an unknown code, `403
   WRONG_ORGANIZATION` for another organisation), and the organisation is not linked to another
   MTO code (`409 ALREADY_LINKED`; the same code again is accepted, so a retry is safe). It then
   saves the code and connects as a member pasting it would, and sends its stats.
   Answers: `202 { "accepted": true }`; `409 NOT_READY` while the plugin is not installed in that
   organisation or its scopes are not granted yet (MTO retries); `502 MTO_UNREACHABLE`.
   `links.provision` retries `NOT_READY` and network errors with backoff for 24 hours.
4. `status` answers gain `expectedOrgId` (null for a code staff made by hand). `connect` from an
   organisation other than `expectedOrgId` answers `403 WRONG_ORGANIZATION`.

A company can also sign up with the erxes.io code alone, as education's centers do, with no MTO
website account: the website's server calls `/api/portal/v1/company-signup` (`/code`, `/verify`,
then `POST /company-signup` with the owner token in `X-Owner-Token`; `GET /me` and `/open` serve the
website's "my company" page). MTO reads the owner's address from the partner API `GET
/customers/me`, finds or makes the core customer with that address, starts its registration and
makes the workspace in one call. Like education's centers, one owner may register several
companies: each company is its own registration (one per company name), `GET /me` lists them as
`companies`, and `/open` takes the chosen company's `registrationId` (the newest when it is left
out). The same company name can't be registered twice, or as two types. A later MTO
website sign-in with the same address reaches the same customer and its own (non-company)
registration. The website's one login form asks `POST /company-signup/login-code`
first: for an address with a company registration it emails erxes.io's code and answers `company:
true`, so the owner signs in with erxes.io and lands on the "my company" page; any other address
answers `company: false` and signs in with core's portal code. Right after sign-up the website
signs the owner into the new workspace with `/open`, where the owner fills the registration form
(see below); the "my company" page shows the form's state and opens the workspace again.

## Members' pages (in the member's workspace)

A member company fills its MTO registration inside its PMS or TMS, never on the website, and posts
its job offers there. The connection reaches the company's registration, whoever started it: the
owner's sign-up on the website, MTO's staff, or the workspace itself with `POST /registration`
when the company was connected with a code MTO made by hand (as a center that pastes its
erxes.education code lists itself from its own workspace). The workspace draws the pages itself
from these calls, made by its API with the saved code as the bearer token:

| Call                                        | Body or query                | Answer                                 |
| ------------------------------------------- | ---------------------------- | -------------------------------------- |
| `GET /network/v1/membership`                | none                         | `{ "active", "status", "validUntil" }` |
| `GET /network/v1/registration`              | `?language=mn\|en`           | `RegistrationPage`                     |
| `POST /network/v1/registration`             | `?language=mn\|en`           | `RegistrationPage`                     |
| `PATCH /network/v1/registration`            | `{ "answers", "branchIds" }` | `{ "registration": { id, status } }`   |
| `PUT /network/v1/registration/renewal`      | `{ "answers", "branchIds" }` | `{ "registration": { id, status } }`   |
| `POST /network/v1/registration/files`       | the file's bytes             | `{ "key", "name" }`                    |
| `GET /network/v1/my-jobs`                   | none                         | `{ "items" }`                          |
| `POST /network/v1/my-jobs`                  | the job offer                | the job offer                          |
| `PATCH /network/v1/my-jobs/{id}`            | the fields to change         | the job offer                          |
| `DELETE /network/v1/my-jobs/{id}`           | none                         | `{ "id" }`                             |
| `GET /network/v1/my-jobs/{id}/applications` | none                         | `{ "items" }`                          |

- `membership`: `active` is true once MTO accepted the registration and the membership is paid (or
  staff set it active by hand). `status` is the registration's staff status (`active`, `pending`,
  `expired`, `materials_ended`, `suspended`), or `payment_pending` while accepted but unpaid; null
  when the company has no registration. The workspace unlocks its member pages on `active`.
- `RegistrationPage` is `{ registration, review, form, renewalForm, branches, locations, fee, bank }`:
  - `registration`: `status` (`draft` or `submitted`), `answers`, `branchIds`, `fileNames` (file key
    to name), `renewalAnswers`.
  - `review`: the applicant's review, as the website shows it (`status` from `admin_pending` to
    `active`, `paymentStatus`, `rejectionReason`, `renewalForm: due | sent`, an open online
    `payment`), null for a draft.
  - `form` and `renewalForm` (the latter only while the renewal is due): `{ tabs: [{ key, title,
    groups: [{ key, title, repeat, fields }] }] }` in the asked language, with MTO's form settings
    applied and the questions staff answer left out. A field has `key`, `kind` (`text`,
    `textarea`, `date`, `boolean`, `select`, `multiselect`, `checkbox_group`, `file`, `file_list`),
    `label`, `required`, and may have `options`, `radio`, `acknowledgment`, `location` with
    `locationPrefix` (choices from `locations`), `showWhen`/`hideWhen` (`{ key, value, also? }`) and
    `otherOf`. A `repeat` group (staff) answers a list of rows under the group's key.
  - `branches`: the branch associations this membership type may join (up to three, when the
    answer to `branchAssociationJoin` is `Yes`).
  - `fee`: `joining` (what the member pays now) and `annual`; `bank`: the account for transfers.
- `POST /registration` starts the company's registration as a draft, of the membership type MTO
  gave the company, and answers its page; a company that already has one gets that one. A type
  with no registration form answers `400 BAD_REQUEST`. A registration started this way has no
  website account, so MTO makes no online invoice for it: the member pays by bank transfer and
  staff mark it paid.
- `PATCH /registration` sends a draft, or a registration staff rejected; a submitted one answers
  `409 CONFLICT`. Files go up first, one per call, with the name in `X-MTO-Filename` (URI-encoded)
  and the type in `Content-Type`, at most 5 MB; the answer's `key` is the answer's value.
- `my-jobs` are the company's own job offers, answered `403 NOT_A_MEMBER` until `active`. A job
  offer has `title` (required), `status` (`draft` or `published`), `companyName` (the company's
  name when empty), `location`, `employmentType`, salary, `deadline`, `summary`, `description`,
  `responsibilities`, `requirements`, `benefits` and contacts; MTO publishes it on the website's
  job list. `items` in the list carry `applicationCount`. Individual MTO members apply on the
  website; an application has `name`, `email`, `phone`, `message`, `createdAt` and `files`
  (`{ id, name, url }`, the url a short-lived download link). Bad bodies answer
  `400 INVALID_JOB_OFFER`; another organisation's offer answers `404 NOT_FOUND`.
- Refusals: `409 NOT_CONNECTED`, `404 NO_REGISTRATION` (the company has no registration yet: `POST /registration` starts one), `400
  INVALID_QUERY`/`INVALID_REGISTRATION`/`INVALID_RENEWAL` with `issues`, and MTO's own codes
  (`BAD_REQUEST`, `NOT_FOUND`, `CONFLICT`) with their message.

PMS and TMS builds from before these calls open the website's form in a frame instead: `POST
/network/v1/form-session` answers `{ url, expiresIn }`, `<website>/embed/registration#session=<token>`
valid for two hours (`409 WEBSITE_NOT_SET` without the `websiteUrl` setting; `404 NO_REGISTRATION`
for a registration with no website account). The website sends the
token as `X-MTO-Session` on the portal registration routes, which then reach that registration only.
