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
