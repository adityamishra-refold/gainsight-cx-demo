// Read queries for the UI (server components only).
import { query } from './db';

export const PAGE_SIZE = 25;

type Row = Record<string, unknown>;

function where(parts: (string | false | undefined)[]) {
  const p = parts.filter(Boolean);
  return p.length ? `where ${p.join(' and ')}` : '';
}

export async function dashboardStats() {
  const [kpis, health, sources, renewals, tickets, activity] = await Promise.all([
    query(`
      select
        (select count(*) from accounts) as accounts,
        (select coalesce(sum(arr), 0) from accounts where status <> 'churned') as arr,
        (select round(avg(health_score)) from accounts where health_score is not null) as avg_health,
        (select count(*) from accounts where health_score < 40 and status <> 'churned') as at_risk,
        (select count(*) from contacts) as contacts,
        (select count(*) from tickets where status in ('new','open','pending','on_hold')) as open_tickets,
        (select count(*) from tickets where status in ('new','open','pending','on_hold') and priority in ('high','urgent')) as urgent_tickets,
        (select count(*) from accounts where renewal_date between current_date and current_date + 90) as renewals_90,
        (select coalesce(sum(arr), 0) from accounts where renewal_date between current_date and current_date + 90) as renewals_90_arr
    `),
    query(`
      select
        count(*) filter (where health_score >= 70) as healthy,
        count(*) filter (where health_score between 40 and 69) as attention,
        count(*) filter (where health_score < 40) as at_risk,
        count(*) filter (where health_score is null) as unscored
      from accounts where status <> 'churned'
    `),
    query(`
      select source, sum(accounts)::int as accounts, sum(contacts)::int as contacts, sum(tickets)::int as tickets from (
        select source, count(*) as accounts, 0 as contacts, 0 as tickets from accounts group by source
        union all select source, 0, count(*), 0 from contacts group by source
        union all select source, 0, 0, count(*) from tickets group by source
      ) s group by source order by sum(accounts + contacts + tickets) desc
    `),
    query(`
      select id, name, arr, health_score, renewal_date, csm_email from accounts
      where renewal_date >= current_date and status <> 'churned'
      order by renewal_date asc limit 6
    `),
    query(`
      select t.id, t.subject, t.status, t.priority, t.opened_at, t.created_at, t.source, a.name as account_name, a.id as account_id
      from tickets t left join accounts a on a.id = t.account_id
      order by coalesce(t.opened_at, t.created_at) desc limit 6
    `),
    query(`
      select * from (
        select created_at, 'api' as kind, method || ' ' || path as title, status, records, result, error_code from api_log
        where method <> 'GET'
        union all
        select created_at, kind, title, null, null, null, null from activity_log
      ) x order by created_at desc limit 8
    `),
  ]);
  return {
    kpis: kpis.rows[0],
    health: health.rows[0],
    sources: sources.rows,
    renewals: renewals.rows,
    tickets: tickets.rows,
    activity: activity.rows,
  };
}

export interface ListParams {
  q?: string;
  page?: number;
  [key: string]: string | number | undefined;
}

export async function listAccountsUI(p: ListParams) {
  const args: unknown[] = [];
  const a = (v: unknown) => (args.push(v), `$${args.length}`);
  const w = where([
    p.q ? `(name ilike ${a(`%${p.q}%`)} or domain ilike $${args.length})` : false,
    p.stage ? `stage = ${a(p.stage)}` : false,
    p.tier ? `customer_tier_c = ${a(p.tier)}` : false,
    p.source ? `source = ${a(p.source)}` : false,
    p.health === 'at_risk' ? 'health_score < 40' : p.health === 'attention' ? 'health_score between 40 and 69' : p.health === 'healthy' ? 'health_score >= 70' : false,
  ]);
  const sort = p.sort === 'arr' ? 'arr desc nulls last' : p.sort === 'health' ? 'health_score asc nulls last' : p.sort === 'renewal' ? 'renewal_date asc nulls last' : 'updated_at desc';
  const page = Math.max(1, Number(p.page) || 1);
  const countArgs = [...args];
  const [rows, count] = await Promise.all([
    query(`select * from accounts ${w} order by ${sort}, id limit ${PAGE_SIZE} offset ${(page - 1) * PAGE_SIZE}`, args),
    query<{ total: number }>(`select count(*) as total from accounts ${w}`, countArgs),
  ]);
  return { rows: rows.rows, total: count.rows[0].total, page };
}

export async function getAccountUI(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [acc, contacts, tickets, csm] = await Promise.all([
    query('select * from accounts where id = $1', [id]),
    query('select * from contacts where account_id = $1 order by is_primary desc, last_name nulls last limit 100', [id]),
    query('select * from tickets where account_id = $1 order by coalesce(opened_at, created_at) desc limit 100', [id]),
    query('select u.* from users u join accounts a on lower(a.csm_email) = lower(u.email) where a.id = $1', [id]),
  ]);
  if (!acc.rows[0]) return null;
  return { account: acc.rows[0], contacts: contacts.rows, tickets: tickets.rows, csm: csm.rows[0] as Row | undefined };
}

export async function listContactsUI(p: ListParams) {
  const args: unknown[] = [];
  const a = (v: unknown) => (args.push(v), `$${args.length}`);
  const w = where([
    p.q ? `(c.first_name ilike ${a(`%${p.q}%`)} or c.last_name ilike $${args.length} or c.email ilike $${args.length} or a.name ilike $${args.length})` : false,
    p.source ? `c.source = ${a(p.source)}` : false,
    p.role ? `c.role = ${a(p.role)}` : false,
  ]);
  const page = Math.max(1, Number(p.page) || 1);
  const countArgs = [...args];
  const from = 'from contacts c left join accounts a on a.id = c.account_id';
  const [rows, count] = await Promise.all([
    query(`select c.*, a.name as account_name ${from} ${w} order by c.updated_at desc, c.id limit ${PAGE_SIZE} offset ${(page - 1) * PAGE_SIZE}`, args),
    query<{ total: number }>(`select count(*) as total ${from} ${w}`, countArgs),
  ]);
  return { rows: rows.rows, total: count.rows[0].total, page };
}

export async function listTicketsUI(p: ListParams) {
  const args: unknown[] = [];
  const a = (v: unknown) => (args.push(v), `$${args.length}`);
  const w = where([
    p.q ? `(t.subject ilike ${a(`%${p.q}%`)} or t.requester_email ilike $${args.length} or a.name ilike $${args.length})` : false,
    p.status === 'unresolved' ? `t.status in ('new','open','pending','on_hold')` : p.status ? `t.status = ${a(p.status)}` : false,
    p.priority ? `t.priority = ${a(p.priority)}` : false,
    p.source ? `t.source = ${a(p.source)}` : false,
  ]);
  const page = Math.max(1, Number(p.page) || 1);
  const countArgs = [...args];
  const from = 'from tickets t left join accounts a on a.id = t.account_id';
  const [rows, count] = await Promise.all([
    query(
      `select t.*, a.name as account_name ${from} ${w} order by coalesce(t.opened_at, t.created_at) desc, t.id limit ${PAGE_SIZE} offset ${(page - 1) * PAGE_SIZE}`,
      args,
    ),
    query<{ total: number }>(`select count(*) as total ${from} ${w}`, countArgs),
  ]);
  return { rows: rows.rows, total: count.rows[0].total, page };
}

export async function distinctSources(table: 'accounts' | 'contacts' | 'tickets'): Promise<string[]> {
  const { rows } = await query<{ source: string }>(`select distinct source from ${table} order by 1`);
  return rows.map((r) => r.source);
}

export async function getIntegration(slug: string) {
  const { rows } = await query('select * from integrations where slug = $1', [slug]);
  return rows[0] as Row | undefined;
}

export async function recentApiLog(limit = 25, object?: string) {
  const { rows } = object
    ? await query('select * from api_log where object = $1 order by created_at desc limit $2', [object, limit])
    : await query('select * from api_log order by created_at desc limit $1', [limit]);
  return rows;
}

export async function recentActivity(kinds: string[], limit = 10) {
  const { rows } = await query('select * from activity_log where kind = any($1::text[]) order by created_at desc limit $2', [kinds, limit]);
  return rows;
}

export async function sourceCounts(source: string) {
  const { rows } = await query(
    `select (select count(*) from accounts where source = $1) accounts,
            (select count(*) from contacts where source = $1) contacts,
            (select count(*) from tickets where source = $1) tickets,
            (select max(last_synced_at) from tickets where source = $1) last_ticket_sync,
            greatest((select max(updated_at) from accounts where source = $1), (select max(updated_at) from contacts where source = $1)) last_crm_sync`,
    [source],
  );
  return rows[0];
}

export async function listUsers() {
  const { rows } = await query('select * from users order by name');
  return rows;
}
