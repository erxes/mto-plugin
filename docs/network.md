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
`companies`, and `/open` and `/form-session` take the chosen company's `registrationId` (the newest
when it is left out). The same company name can't be registered twice, or as two types. A later MTO
website sign-in with the same address reaches the same customer and its own (non-company)
registration. The website's one login form asks `POST /company-signup/login-code`
first: for an address with a company registration it emails erxes.io's code and answers `company:
true`, so the owner signs in with erxes.io and lands on the "my company" page; any other address
answers `company: false` and signs in with core's portal code. On that page `POST
/company-signup/form-session` gives the website the same form session a workspace gets (see below),
so the owner fills the registration form, with up to three branch associations, on the website; the
workspace opens in a new tab.

## Registration form (opened from the member's workspace)

A member company fills its MTO registration inside its PMS or TMS, never on the website. The
workspace shows MTO's website form in a frame:

1. A workspace user with the plugin's MTO registration permission opens the MTO page. The plugin
   calls `POST <u>/network/v1/form-session` with the saved code as the bearer token.
2. MTO answers `{ url, expiresIn }`: `<website>/embed/registration#session=<token>`, valid for two
   hours. The website address is the `websiteUrl` MTO setting. Refusals: `409 NOT_CONNECTED`,
   `404 NO_REGISTRATION` (the company did not register on the website), `409 WEBSITE_NOT_SET`.
3. The plugin shows `url` in an iframe and asks for a new one when it expires. The token never
   leaves the URL fragment, so it reaches no server log.
4. The website sends the token as `X-MTO-Session` on the portal registration routes, instead of a
   signed-in customer. MTO lets it read and submit that registration, read its review and upload
   its files; every other portal route answers `403`.

The applicant edits a draft, or a registration staff rejected; a submitted one is read-only.
