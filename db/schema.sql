-- Gainsight CX demo schema (Postgres 15+).
-- Standard fields are plain snake_case. Customer-defined custom fields end in _c.
-- Every synced object carries external_id (the id in the source system) and source.
-- Safe to re-run: everything is CREATE ... IF NOT EXISTS / CREATE OR REPLACE.

-- ------------------------------------------------------------------ shared

create or replace function gscx_set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ------------------------------------------------------------------ users (CSMs, support agents)

create table if not exists users (
  id          uuid primary key default gen_random_uuid(),
  email       text not null unique,
  name        text not null,
  role        text not null default 'csm' check (role in ('csm', 'support', 'admin')),
  title       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ------------------------------------------------------------------ accounts

create table if not exists accounts (
  id                     uuid primary key default gen_random_uuid(),
  external_id            text unique,
  source                 text not null default 'gainsight_cx',
  name                   text not null,
  domain                 text,
  industry               text,
  employee_count         integer,
  annual_revenue         numeric(16,2),
  arr                    numeric(14,2),
  stage                  text check (stage in ('new_customer','onboarding','adopting','expanding','at_risk','churned')),
  status                 text not null default 'active' check (status in ('active','inactive','churned')),
  health_score           integer check (health_score between 0 and 100),
  csm_email              text,
  renewal_date           date,
  phone                  text,
  billing_city           text,
  billing_state          text,
  billing_country        text,
  -- custom fields
  customer_tier_c        text check (customer_tier_c in ('enterprise','mid_market','smb')),
  region_c               text,
  nps_score_c            integer check (nps_score_c between -100 and 100),
  contract_start_date_c  date,
  product_plan_c         text,
  onboarding_status_c    text,
  -- sync bookkeeping
  last_synced_at         timestamptz,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

create index if not exists accounts_name_idx       on accounts (lower(name));
create index if not exists accounts_domain_idx     on accounts (lower(domain));
create index if not exists accounts_updated_at_idx on accounts (updated_at desc);
create index if not exists accounts_source_idx     on accounts (source);

-- ------------------------------------------------------------------ contacts

create table if not exists contacts (
  id                      uuid primary key default gen_random_uuid(),
  external_id             text unique,
  source                  text not null default 'gainsight_cx',
  account_id              uuid references accounts(id) on delete set null,
  account_external_id     text,
  first_name              text,
  last_name               text,
  email                   text,
  phone                   text,
  title                   text,
  department              text,
  role                    text check (role in ('champion','decision_maker','executive_sponsor','end_user','billing')),
  is_primary              boolean not null default false,
  status                  text not null default 'active' check (status in ('active','inactive')),
  last_activity_at        timestamptz,
  linkedin_url            text,
  -- custom fields
  persona_c               text,
  preferred_language_c    text,
  last_nps_response_c     integer check (last_nps_response_c between 0 and 10),
  marketing_opt_in_c      boolean,
  contact_score_c         integer,
  -- sync bookkeeping
  last_synced_at          timestamptz,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

create index if not exists contacts_account_id_idx   on contacts (account_id);
create index if not exists contacts_account_ext_idx  on contacts (account_external_id);
create index if not exists contacts_email_idx        on contacts (lower(email));
create index if not exists contacts_updated_at_idx   on contacts (updated_at desc);

-- ------------------------------------------------------------------ tickets

create table if not exists tickets (
  id                      uuid primary key default gen_random_uuid(),
  external_id             text unique,
  source                  text not null default 'gainsight_cx',
  account_id              uuid references accounts(id) on delete set null,
  account_external_id     text,
  contact_id              uuid references contacts(id) on delete set null,
  contact_external_id     text,
  subject                 text not null,
  description             text,
  status                  text not null default 'new' check (status in ('new','open','pending','on_hold','solved','closed')),
  priority                text check (priority in ('low','normal','high','urgent')),
  type                    text check (type in ('question','incident','problem','task')),
  channel                 text,
  requester_email         text,
  requester_name          text,
  assignee_email          text,
  tags                    text[] not null default '{}',
  opened_at               timestamptz,
  resolved_at             timestamptz,
  due_at                  timestamptz,
  -- custom fields
  product_area_c          text,
  sla_breached_c          boolean,
  csat_score_c            integer check (csat_score_c between 1 and 5),
  escalation_level_c      text check (escalation_level_c in ('none','tier1','tier2','executive')),
  sentiment_c             text check (sentiment_c in ('positive','neutral','negative')),
  -- sync bookkeeping
  last_synced_at          timestamptz,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

create index if not exists tickets_account_id_idx  on tickets (account_id);
create index if not exists tickets_contact_id_idx  on tickets (contact_id);
create index if not exists tickets_status_idx      on tickets (status);
create index if not exists tickets_updated_at_idx  on tickets (updated_at desc);

-- ------------------------------------------------------------------ reference resolution
-- Lets a sync write the source system's ids (account_external_id, contact_external_id)
-- or just a requester email, directly to Postgres or through the API, and get the
-- Gainsight CX ids filled in.

create or replace function gscx_resolve_contact_refs() returns trigger
language plpgsql as $$
begin
  if new.account_id is null and new.account_external_id is not null then
    select id into new.account_id from accounts where external_id = new.account_external_id;
  end if;
  return new;
end $$;

create or replace function gscx_resolve_ticket_refs() returns trigger
language plpgsql as $$
begin
  if new.contact_id is null and new.contact_external_id is not null then
    select id into new.contact_id from contacts where external_id = new.contact_external_id;
  end if;
  if new.contact_id is null and new.requester_email is not null then
    select id into new.contact_id from contacts
     where lower(email) = lower(new.requester_email)
     order by is_primary desc, updated_at desc limit 1;
  end if;
  if new.account_id is null and new.account_external_id is not null then
    select id into new.account_id from accounts where external_id = new.account_external_id;
  end if;
  if new.account_id is null and new.contact_id is not null then
    select account_id into new.account_id from contacts where id = new.contact_id;
  end if;
  if new.account_id is null and new.requester_email like '%@%' then
    select id into new.account_id from accounts
     where lower(domain) = lower(split_part(new.requester_email, '@', 2))
     order by arr desc nulls last limit 1;
  end if;
  return new;
end $$;

drop trigger if exists users_updated_at on users;
create trigger users_updated_at before update on users
  for each row execute function gscx_set_updated_at();

drop trigger if exists accounts_updated_at on accounts;
create trigger accounts_updated_at before update on accounts
  for each row execute function gscx_set_updated_at();

drop trigger if exists contacts_updated_at on contacts;
create trigger contacts_updated_at before update on contacts
  for each row execute function gscx_set_updated_at();
drop trigger if exists contacts_resolve_refs on contacts;
create trigger contacts_resolve_refs before insert or update on contacts
  for each row execute function gscx_resolve_contact_refs();

drop trigger if exists tickets_updated_at on tickets;
create trigger tickets_updated_at before update on tickets
  for each row execute function gscx_set_updated_at();
drop trigger if exists tickets_resolve_refs on tickets;
create trigger tickets_resolve_refs before insert or update on tickets
  for each row execute function gscx_resolve_ticket_refs();

-- ------------------------------------------------------------------ app bookkeeping

create table if not exists integrations (
  slug          text primary key,
  status        text not null default 'disconnected' check (status in ('disconnected','connected')),
  sync_active   boolean not null default false,
  config        jsonb not null default '{}'::jsonb,
  connected_at  timestamptz,
  activated_at  timestamptz,
  updated_at    timestamptz not null default now()
);

create table if not exists activity_log (
  id          bigserial primary key,
  created_at  timestamptz not null default now(),
  kind        text not null,
  title       text not null,
  detail      jsonb
);

create table if not exists api_log (
  id           bigserial primary key,
  created_at   timestamptz not null default now(),
  method       text not null,
  path         text not null,
  status       integer not null,
  object       text,
  records      integer,
  result       text,
  error_code   text,
  duration_ms  integer,
  client       text
);
create index if not exists api_log_created_at_idx on api_log (created_at desc);

-- ------------------------------------------------------------------ Supabase hardening
-- Supabase exposes the public schema through its REST API to anyone holding the
-- publishable key. Turning RLS on with no policies closes that door. The app and
-- Refold connect as the table owner (postgres), which RLS does not apply to.

alter table users        enable row level security;
alter table accounts     enable row level security;
alter table contacts     enable row level security;
alter table tickets      enable row level security;
alter table integrations enable row level security;
alter table activity_log enable row level security;
alter table api_log      enable row level security;
