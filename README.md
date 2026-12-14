# Gainsight CX — demo sandbox

A stand-in for a Gainsight Customer Success tenant, built for the Refold demo. It has:

- **App**: Home dashboard, Customers (accounts), People (contacts), Tickets, Integrations, Developer API.
- **REST API**: create, read, update and delete for accounts, contacts, tickets and users. Uses an API key header, upsert by external id, bulk upsert and an OpenAPI spec. The Refold universal connector is built from this spec.
- **Postgres backend**: Supabase. Refold workflows can write to it directly with the Postgres connector, or go through the API.

This is not the real Gainsight API. Field names are deliberately different from HubSpot's and Zendesk's, so the mappings have real work to show.

## Run it

```bash
npm install
npm run db:setup     # apply db/schema.sql (safe to re-run)
npm run db:seed      # RESET: wipe everything, load 10 accounts / 5 contacts / 6 tickets / 5 users
npm run dev          # http://localhost:3000
```

`.env.local` (not committed):

| Variable | What |
|---|---|
| `DATABASE_URL` | Supabase **transaction pooler** (port 6543). The `@` in the password is written as `%40`. |
| `GSCX_API_KEY` | API key for the REST API (`X-API-Key` header). |
| `REFOLD_API_KEY` | Refold **test** API key (`tk…`, Settings → Workspace Settings → Credentials). Server-only. |
| `REFOLD_BASE_URL` | `https://app.refold.ai` |
| `REFOLD_LINKED_ACCOUNT_ID` | `Gainsight_CX`: the linked account every token, connection and run belongs to. |
| `REFOLD_ZENDESK_SLUG` | Zendesk app slug in Refold (default `zendesk`). |
| `REFOLD_ZENDESK_WORKFLOW_ID` | Zendesk ticket-sync workflow. Turned on and off for Gainsight_CX when the sync is activated or paused. |
| `REFOLD_HUBSPOT_WORKFLOW_ID` / `REFOLD_HUBSPOT_PROJECT_ID` | HubSpot main workflow. **Enrich from HubSpot** runs it through the Refold execute API. |
| `HUBSPOT_ENRICH_URL`, `HUBSPOT_ENRICH_HEADERS`, `ZENDESK_CONNECT_URL` | Fallbacks used only when the Refold settings above are empty. |

## Refold embed

- `GET /api/refold/token` mints a session token for `Gainsight_CX`. It calls `POST {REFOLD_BASE_URL}/api/v2/public/session-token` with the org API key, server-side. The browser uses that token with `@refoldai/refold-js`.
- **Connect Zendesk** calls `POST /api/v2/public/connect-url`, which returns a single-use link valid for 5 minutes, and opens the Refold Connect Portal in a new tab. The page then polls `refold.getApp('zendesk')` until the connection appears, and records it.
- **Save & activate** turns on the Zendesk workflow for Gainsight_CX with `refold.config()` and `toggleConfigWorkflow()`. **Pause** turns it off, and **Disconnect** calls `refold.disconnect('zendesk')`.
- **Enrich from HubSpot** calls `POST /api/v2/public/workflow/{id}/execute` with `linked_account_id: Gainsight_CX`.
- `/api/refold/token` has no login, like the rest of the app. Anyone with the URL can get a token for Gainsight_CX.

## API

```
GET    /api/v1/me                                  connection test
GET    /api/v1/{object}                            list: ?page ?limit(≤200) ?q ?updated_since ?sort ?external_id ?source + field filters
POST   /api/v1/{object}                            create
GET    /api/v1/{object}/{id}                       get
PATCH  /api/v1/{object}/{id}                       partial update
DELETE /api/v1/{object}/{id}                       delete
GET|PUT|DELETE /api/v1/{object}/external/{ext_id}  get / idempotent upsert / delete by source-system id
POST   /api/v1/{object}/bulk                       bulk upsert ≤1000, per-record results
GET|PATCH /api/v1/integrations/{slug}              settings chosen in the app (e.g. Zendesk sync filters)
GET    /openapi.json                               OpenAPI 3 spec (public; ?download=1)

{object} = accounts | contacts | tickets | users
```

- **Auth**: send `X-API-Key: <GSCX_API_KEY>` or `Authorization: Bearer <key>`.
- **Lists** return `{ data, page, limit, total, has_more, next_page }`.
- **Upsert**: `PUT …/external/{id}` returns 201 `created`, or 200 `updated` or `unchanged`. The `X-Upsert-Result` header carries the same value. Only the fields you send are written.
- **Errors** look like `{ "error": { "code", "message", "details": [{ field, code, message }] } }`. Unknown fields are ignored and listed in `X-Ignored-Fields`.

### Validation (on purpose, so transformations and the recovery queue have something to show)

| Code | When |
|---|---|
| `missing_required_field` | `accounts.name`, `contacts.email`, `tickets.subject`, `tickets.requester_email` |
| `invalid_date_format` | `date` fields must be `YYYY-MM-DD`. A HubSpot epoch-ms value or an ISO timestamp is rejected. |
| `invalid_datetime_format` | `datetime` fields must be ISO 8601 |
| `invalid_enum_value` | e.g. Zendesk `hold` must become `on_hold`, and HubSpot `lifecyclestage` must be mapped to `stage` |
| `out_of_range` | `health_score` 0–100, `nps_score_c` −100…100, `csat_score_c` 1–5 |
| `reference_not_found` | `account_external_id` / `contact_external_id` that hasn't been synced yet |
| `user_mapping_missing` | `tickets.assignee_email` that is not a Gainsight CX user (`GET /api/v1/users`) |

## Data model

Custom fields end in `_c`. Every synced object has `external_id` (unique), `source` (`hubspot`, `zendesk`, `api`…) and `last_synced_at`. See `src/lib/models.ts`, or the Developer API page.

- **accounts**: name, domain, industry, employee_count, annual_revenue, arr, stage, status, health_score, csm_email, renewal_date (date), phone, billing_* · custom: customer_tier_c, region_c, nps_score_c, contract_start_date_c (date), product_plan_c, onboarding_status_c
- **contacts**: account_id / account_external_id, first_name, last_name, email, phone, title, department, role, is_primary, status, last_activity_at, linkedin_url · custom: persona_c, preferred_language_c, last_nps_response_c, marketing_opt_in_c, contact_score_c
- **tickets**: account_id / account_external_id, contact_id / contact_external_id, subject, description, status, priority, type, channel, requester_email, requester_name, assignee_email, tags (text[]), opened_at, resolved_at, due_at · custom: product_area_c, sla_breached_c, csat_score_c, escalation_level_c, sentiment_c
- **users**: email, name, role (`csm` | `support` | `admin`), title

## Notes for the Refold workflows

**HubSpot historical load (writes directly to Postgres)**

- Upsert with `insert … on conflict (external_id) do update …`.
- Load **accounts first, then contacts**. Write the HubSpot company id into `contacts.account_external_id`. A database trigger fills in `account_id` from it, so no lookup step is needed.
- The `updated_at` timestamp is maintained by a trigger.
- Use `source = 'hubspot'` so the dashboard's "Records by source" panel and the Customers source filter pick it up.

**Zendesk ticket sync (through the API)**

- Upsert each ticket with `PUT /api/v1/tickets/external/ZD-{id}`, or in batches with `POST /api/v1/tickets/bulk`.
- Tickets link themselves to a contact and account by `requester_email`. No ids are needed.
- On each run, read the customer's choices from `GET /api/v1/integrations/zendesk`. It returns `sync_active`, `config.statuses`, `config.min_priority` and `config.mappings`.
- To set up the recovery-queue demo, create a Zendesk ticket that triggers one of these errors:
  - the requester has no email: `missing_required_field`
  - the ticket is assigned to an agent who isn't in Gainsight CX users: `user_mapping_missing`

  Fix the ticket in Zendesk, then resolve it in Refold.

## Reset before the demo

```bash
npm run db:seed
```

This wipes every record, including HubSpot and Zendesk data, the API log and the Zendesk connection, and reloads the sample set.

## Security

Row-level security is on for every table, with no policies. This blocks Supabase's public REST API, which can be reached with the publishable key. The app and Refold connect as `postgres`, the table owner, so RLS doesn't apply to them. The app UI has no login, and the Developer page can reveal the API key. Keep the URL to the demo audience.
