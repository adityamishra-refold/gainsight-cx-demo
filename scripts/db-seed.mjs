// Resets the demo to its starting state: wipes every record and loads a small sample set
// (10 accounts, 5 contacts, 6 tickets, 5 users), so the app looks nearly empty before
// "Enrich from HubSpot" runs.  Usage: npm run db:seed
import pg from 'pg';

const client = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await client.connect();

const users = [
  ['priya.nair@gainsightcx.demo', 'Priya Nair', 'csm', 'Senior CSM'],
  ['marcus.lee@gainsightcx.demo', 'Marcus Lee', 'csm', 'CSM, Mid-Market'],
  ['elena.rossi@gainsightcx.demo', 'Elena Rossi', 'csm', 'Strategic CSM'],
  ['sam.carter@gainsightcx.demo', 'Sam Carter', 'support', 'Support Engineer'],
  ['admin@gainsightcx.demo', 'Demo Admin', 'admin', 'CS Operations'],
  // The Zendesk agent in the demo help desk, so synced tickets map their assignee.
  ['aditya.mishra@refold.ai', 'Aditya Mishra', 'support', 'Support Agent'],
];

// name, domain, industry, employees, annual_revenue, arr, stage, health, csm, renewal, city, state, country, tier, region, nps, contract_start, plan, onboarding
const accounts = [
  ['Northwind Logistics', 'northwind.io', 'Logistics', 1200, 310000000, 184000, 'adopting', 82, 'priya.nair@gainsightcx.demo', '2027-03-31', 'Chicago', 'IL', 'US', 'enterprise', 'AMER', 46, '2025-04-01', 'Enterprise Plus', 'complete'],
  ['Acme Robotics', 'acmerobotics.com', 'Manufacturing', 860, 145000000, 96000, 'expanding', 91, 'priya.nair@gainsightcx.demo', '2027-01-15', 'Austin', 'TX', 'US', 'enterprise', 'AMER', 62, '2024-01-15', 'Enterprise', 'complete'],
  ['Brightpath Health', 'brightpath.health', 'Healthcare', 2400, 520000000, 240000, 'at_risk', 38, 'elena.rossi@gainsightcx.demo', '2027-02-28', 'Boston', 'MA', 'US', 'enterprise', 'AMER', -12, '2024-03-01', 'Enterprise Plus', 'complete'],
  ['Lumen Retail Group', 'lumenretail.co', 'Retail', 540, 88000000, 42000, 'onboarding', 67, 'marcus.lee@gainsightcx.demo', '2027-11-30', 'Seattle', 'WA', 'US', 'mid_market', 'AMER', null, '2026-11-01', 'Growth', 'in_progress'],
  ['Kestrel Fintech', 'kestrelfin.com', 'Financial Services', 310, 64000000, 58000, 'adopting', 74, 'marcus.lee@gainsightcx.demo', '2027-06-30', 'London', null, 'GB', 'mid_market', 'EMEA', 31, '2025-07-01', 'Growth', 'complete'],
  ['Orbital Media', 'orbitalmedia.tv', 'Media', 150, 21000000, 18000, 'new_customer', 70, 'marcus.lee@gainsightcx.demo', '2027-12-10', 'Berlin', null, 'DE', 'smb', 'EMEA', null, '2026-12-10', 'Starter', 'not_started'],
  ['Summit Analytics', 'summitanalytics.ai', 'Software', 420, 73000000, 87000, 'expanding', 88, 'elena.rossi@gainsightcx.demo', '2027-04-30', 'Bengaluru', 'KA', 'IN', 'mid_market', 'APAC', 55, '2025-05-01', 'Enterprise', 'complete'],
  ['Harbor Insurance', 'harborins.com', 'Insurance', 3100, 900000000, 310000, 'adopting', 59, 'elena.rossi@gainsightcx.demo', '2027-08-31', 'Hartford', 'CT', 'US', 'enterprise', 'AMER', 8, '2024-09-01', 'Enterprise Plus', 'complete'],
  ['Pinecrest Education', 'pinecrest.edu', 'Education', 95, 12000000, 9600, 'at_risk', 29, 'priya.nair@gainsightcx.demo', '2027-01-31', 'Denver', 'CO', 'US', 'smb', 'AMER', -35, '2025-02-01', 'Starter', 'stalled'],
  ['Tidewater Energy', 'tidewater-energy.com', 'Energy', 1800, 640000000, 152000, 'churned', 12, 'priya.nair@gainsightcx.demo', '2026-10-31', 'Houston', 'TX', 'US', 'enterprise', 'AMER', -48, '2023-11-01', 'Enterprise', 'complete'],
];

// account domain, first, last, email, title, department, role, primary, persona, language, last_nps, opt_in, score
const contacts = [
  ['northwind.io', 'Dana', 'Whitfield', 'dana.whitfield@northwind.io', 'VP Operations', 'Operations', 'executive_sponsor', true, 'Economic buyer', 'en', 9, true, 88],
  ['acmerobotics.com', 'Raj', 'Malhotra', 'raj.malhotra@acmerobotics.com', 'Director of IT', 'IT', 'champion', true, 'Technical champion', 'en', 10, true, 94],
  ['brightpath.health', 'Lauren', 'Kim', 'lauren.kim@brightpath.health', 'Head of Patient Experience', 'Operations', 'decision_maker', true, 'Economic buyer', 'en', 4, false, 41],
  ['kestrelfin.com', 'Oliver', 'Grant', 'oliver.grant@kestrelfin.com', 'Product Manager', 'Product', 'end_user', true, 'Power user', 'en', 8, true, 72],
  ['summitanalytics.ai', 'Ananya', 'Iyer', 'ananya.iyer@summitanalytics.ai', 'CTO', 'Engineering', 'executive_sponsor', true, 'Technical champion', 'en', 9, true, 90],
];

// requester email, subject, status, priority, type, channel, assignee, product area, sla breached, csat, escalation, sentiment, opened days ago
const tickets = [
  ['lauren.kim@brightpath.health', 'Dashboards loading slowly for regional managers', 'open', 'high', 'incident', 'email', 'sam.carter@gainsightcx.demo', 'Reporting', true, null, 'tier2', 'negative', 3],
  ['lauren.kim@brightpath.health', 'Renewal pricing question', 'pending', 'normal', 'question', 'web', 'elena.rossi@gainsightcx.demo', 'Billing', false, null, 'none', 'neutral', 6],
  ['raj.malhotra@acmerobotics.com', 'SSO setup for new subsidiary', 'solved', 'normal', 'task', 'email', 'sam.carter@gainsightcx.demo', 'Authentication', false, 5, 'none', 'positive', 12],
  ['oliver.grant@kestrelfin.com', 'Export to CSV drops custom columns', 'open', 'normal', 'problem', 'chat', 'sam.carter@gainsightcx.demo', 'Data export', false, null, 'tier1', 'neutral', 2],
  ['ops@pinecrest.edu', 'Cannot add new teachers as users', 'new', 'urgent', 'incident', 'phone', null, 'User management', true, null, 'tier1', 'negative', 1],
  ['dana.whitfield@northwind.io', 'Request: quarterly business review deck', 'closed', 'low', 'task', 'email', 'priya.nair@gainsightcx.demo', 'Success planning', false, 4, 'none', 'positive', 20],
];

await client.query('begin');
await client.query('truncate tickets, contacts, accounts, users, integrations, activity_log, api_log restart identity cascade');

for (const u of users) {
  await client.query('insert into users (email, name, role, title) values ($1,$2,$3,$4)', u);
}

for (const a of accounts) {
  await client.query(
    `insert into accounts (source, name, domain, industry, employee_count, annual_revenue, arr, stage, health_score, csm_email, renewal_date,
       billing_city, billing_state, billing_country, customer_tier_c, region_c, nps_score_c, contract_start_date_c, product_plan_c, onboarding_status_c,
       status)
     values ('gainsight_cx',$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19, case when $7 = 'churned' then 'churned' else 'active' end)`,
    a,
  );
}

for (const c of contacts) {
  const [domain, ...rest] = c;
  await client.query(
    `insert into contacts (source, account_id, first_name, last_name, email, title, department, role, is_primary,
       persona_c, preferred_language_c, last_nps_response_c, marketing_opt_in_c, contact_score_c, last_activity_at)
     values ('gainsight_cx', (select id from accounts where domain = $1), $2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13, now() - interval '2 days')`,
    [domain, ...rest],
  );
}

for (const t of tickets) {
  const [email, subject, status, priority, type, channel, assignee, area, sla, csat, esc, sentiment, daysAgo] = t;
  const requesterName = email.split('@')[0].replace(/\./g, ' ').replace(/\b\w/g, (m) => m.toUpperCase());
  await client.query(
    `insert into tickets (source, requester_email, requester_name, subject, status, priority, type, channel, assignee_email,
       product_area_c, sla_breached_c, csat_score_c, escalation_level_c, sentiment_c, opened_at, resolved_at, tags)
     values ('gainsight_cx', $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13, now() - ($14 || ' days')::interval,
       case when $4 in ('solved','closed') then now() - (($14::int - 2) || ' days')::interval end, $15)`,
    [email, requesterName, subject, status, priority, type, channel, assignee, area, sla, csat, esc, sentiment, String(daysAgo), [area.toLowerCase().replace(/\s+/g, '-')]],
  );
}

await client.query(
  `insert into integrations (slug, status, sync_active, config) values
     ('hubspot', 'disconnected', false, '{}'),
     ('zendesk', 'disconnected', false, '{}')`,
);
await client.query(`insert into activity_log (kind, title) values ('system', 'Demo data reset to sample records')`);
await client.query('commit');

const counts = await client.query(
  `select (select count(*) from accounts) accounts, (select count(*) from contacts) contacts,
          (select count(*) from tickets) tickets, (select count(*) from users) users,
          (select count(*) from tickets where account_id is not null) linked_tickets`,
);
console.log('Seeded:', counts.rows[0]);
await client.end();
