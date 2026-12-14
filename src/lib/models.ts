// One definition of every API object. Validation, the SQL column allow-list,
// the OpenAPI spec and the Developer page all read from here, so they cannot drift.

export type FieldType = 'string' | 'text' | 'integer' | 'number' | 'boolean' | 'date' | 'datetime' | 'string[]' | 'uuid';

export interface FieldDef {
  name: string;
  type: FieldType;
  label: string;
  description?: string;
  enum?: readonly string[];
  required?: boolean;
  custom?: boolean;
  readOnly?: boolean;
  /** Accepted on write but not stored as given: resolved to a Gainsight CX id. */
  reference?: { object: ObjectName; via: 'id' | 'external_id' };
  min?: number;
  max?: number;
  example?: unknown;
}

export type ObjectName = 'accounts' | 'contacts' | 'tickets' | 'users';

export interface ObjectDef {
  name: ObjectName;
  singular: string;
  label: string;
  description: string;
  table: string;
  search: string[];
  fields: FieldDef[];
  /** Extra list filters beyond the common ones. */
  filters: string[];
  hasExternalId: boolean;
}

const syncFields: FieldDef[] = [
  { name: 'external_id', type: 'string', label: 'External ID', description: 'Id of the record in the source system (e.g. the HubSpot company id or Zendesk ticket id). Unique per object; used for upserts.', example: 'HS-1029384' },
  { name: 'source', type: 'string', label: 'Source', description: 'System the record came from: hubspot, zendesk, salesforce, gainsight_cx, api…', example: 'hubspot' },
  { name: 'last_synced_at', type: 'datetime', label: 'Last synced at', description: 'When an integration last wrote this record.' },
];

const systemFields: FieldDef[] = [
  { name: 'id', type: 'uuid', label: 'ID', readOnly: true, description: 'Gainsight CX id.' },
  { name: 'created_at', type: 'datetime', label: 'Created at', readOnly: true },
  { name: 'updated_at', type: 'datetime', label: 'Updated at', readOnly: true },
];

export const STAGES = ['new_customer', 'onboarding', 'adopting', 'expanding', 'at_risk', 'churned'] as const;
export const TICKET_STATUSES = ['new', 'open', 'pending', 'on_hold', 'solved', 'closed'] as const;
export const PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;

export const MODELS: Record<ObjectName, ObjectDef> = {
  accounts: {
    name: 'accounts',
    singular: 'account',
    label: 'Accounts',
    description: 'Customer companies. The core object of Gainsight CX: health, ARR, renewals and ownership.',
    table: 'accounts',
    search: ['name', 'domain'],
    filters: ['stage', 'status', 'customer_tier_c', 'csm_email'],
    hasExternalId: true,
    fields: [
      ...systemFields,
      ...syncFields,
      { name: 'name', type: 'string', label: 'Account name', required: true, example: 'Northwind Logistics' },
      { name: 'domain', type: 'string', label: 'Domain', description: 'Company website domain, no protocol. Used to link tickets by requester email.', example: 'northwind.io' },
      { name: 'industry', type: 'string', label: 'Industry', example: 'Logistics' },
      { name: 'employee_count', type: 'integer', label: 'Employees', min: 0, example: 1200 },
      { name: 'annual_revenue', type: 'number', label: 'Annual revenue (USD)', min: 0, example: 310000000 },
      { name: 'arr', type: 'number', label: 'ARR (USD)', description: 'Annual recurring revenue with us.', min: 0, example: 184000 },
      { name: 'stage', type: 'string', label: 'Lifecycle stage', enum: STAGES, example: 'adopting' },
      { name: 'status', type: 'string', label: 'Status', enum: ['active', 'inactive', 'churned'], example: 'active' },
      { name: 'health_score', type: 'integer', label: 'Health score', description: '0–100. 70+ is healthy, 40–69 needs attention, below 40 is at risk.', min: 0, max: 100, example: 82 },
      { name: 'csm_email', type: 'string', label: 'CSM email', description: 'Email of the assigned Customer Success Manager.', example: 'priya.nair@gainsightcx.demo' },
      { name: 'renewal_date', type: 'date', label: 'Renewal date', description: 'YYYY-MM-DD.', example: '2027-03-31' },
      { name: 'phone', type: 'string', label: 'Phone' },
      { name: 'billing_city', type: 'string', label: 'City' },
      { name: 'billing_state', type: 'string', label: 'State / region' },
      { name: 'billing_country', type: 'string', label: 'Country', description: 'ISO 3166-1 alpha-2 code.', example: 'US' },
      { name: 'customer_tier_c', type: 'string', label: 'Customer tier', custom: true, enum: ['enterprise', 'mid_market', 'smb'], example: 'enterprise' },
      { name: 'region_c', type: 'string', label: 'Region', custom: true, description: 'AMER, EMEA or APAC.', example: 'AMER' },
      { name: 'nps_score_c', type: 'integer', label: 'Account NPS', custom: true, min: -100, max: 100, example: 46 },
      { name: 'contract_start_date_c', type: 'date', label: 'Contract start date', custom: true, description: 'YYYY-MM-DD.', example: '2025-04-01' },
      { name: 'product_plan_c', type: 'string', label: 'Product plan', custom: true, example: 'Enterprise Plus' },
      { name: 'onboarding_status_c', type: 'string', label: 'Onboarding status', custom: true, example: 'complete' },
    ],
  },
  contacts: {
    name: 'contacts',
    singular: 'contact',
    label: 'Contacts',
    description: 'People at customer accounts.',
    table: 'contacts',
    search: ['first_name', 'last_name', 'email'],
    filters: ['account_id', 'account_external_id', 'role', 'status', 'email'],
    hasExternalId: true,
    fields: [
      ...systemFields,
      ...syncFields,
      { name: 'account_id', type: 'uuid', label: 'Account ID', description: 'Gainsight CX account id.', reference: { object: 'accounts', via: 'id' } },
      { name: 'account_external_id', type: 'string', label: 'Account external ID', description: 'Alternative to account_id: the account’s id in the source system. Resolved to account_id; the account must be synced first.', reference: { object: 'accounts', via: 'external_id' }, example: 'HS-1029384' },
      { name: 'first_name', type: 'string', label: 'First name', example: 'Dana' },
      { name: 'last_name', type: 'string', label: 'Last name', example: 'Whitfield' },
      { name: 'email', type: 'string', label: 'Email', required: true, example: 'dana.whitfield@northwind.io' },
      { name: 'phone', type: 'string', label: 'Phone' },
      { name: 'title', type: 'string', label: 'Job title', example: 'VP Operations' },
      { name: 'department', type: 'string', label: 'Department' },
      { name: 'role', type: 'string', label: 'Role on account', enum: ['champion', 'decision_maker', 'executive_sponsor', 'end_user', 'billing'], example: 'executive_sponsor' },
      { name: 'is_primary', type: 'boolean', label: 'Primary contact', example: true },
      { name: 'status', type: 'string', label: 'Status', enum: ['active', 'inactive'] },
      { name: 'last_activity_at', type: 'datetime', label: 'Last activity' },
      { name: 'linkedin_url', type: 'string', label: 'LinkedIn URL' },
      { name: 'persona_c', type: 'string', label: 'Persona', custom: true, example: 'Economic buyer' },
      { name: 'preferred_language_c', type: 'string', label: 'Preferred language', custom: true, description: 'ISO 639-1 code.', example: 'en' },
      { name: 'last_nps_response_c', type: 'integer', label: 'Last NPS response', custom: true, min: 0, max: 10, example: 9 },
      { name: 'marketing_opt_in_c', type: 'boolean', label: 'Marketing opt-in', custom: true },
      { name: 'contact_score_c', type: 'integer', label: 'Engagement score', custom: true, example: 88 },
    ],
  },
  tickets: {
    name: 'tickets',
    singular: 'ticket',
    label: 'Tickets',
    description: 'Support tickets, usually synced from a help desk such as Zendesk. Linked to a contact and account by requester email when no ids are given.',
    table: 'tickets',
    search: ['subject', 'requester_email'],
    filters: ['account_id', 'contact_id', 'status', 'priority', 'assignee_email', 'requester_email'],
    hasExternalId: true,
    fields: [
      ...systemFields,
      ...syncFields,
      { name: 'account_id', type: 'uuid', label: 'Account ID', reference: { object: 'accounts', via: 'id' } },
      { name: 'account_external_id', type: 'string', label: 'Account external ID', reference: { object: 'accounts', via: 'external_id' } },
      { name: 'contact_id', type: 'uuid', label: 'Contact ID', reference: { object: 'contacts', via: 'id' } },
      { name: 'contact_external_id', type: 'string', label: 'Contact external ID', reference: { object: 'contacts', via: 'external_id' } },
      { name: 'subject', type: 'string', label: 'Subject', required: true, example: 'Dashboards loading slowly' },
      { name: 'description', type: 'text', label: 'Description' },
      { name: 'status', type: 'string', label: 'Status', enum: TICKET_STATUSES, example: 'open' },
      { name: 'priority', type: 'string', label: 'Priority', enum: PRIORITIES, example: 'high' },
      { name: 'type', type: 'string', label: 'Type', enum: ['question', 'incident', 'problem', 'task'], example: 'incident' },
      { name: 'channel', type: 'string', label: 'Channel', example: 'email' },
      { name: 'requester_email', type: 'string', label: 'Requester email', required: true, description: 'Required. Used to link the ticket to a contact, and to an account by email domain.', example: 'lauren.kim@brightpath.health' },
      { name: 'requester_name', type: 'string', label: 'Requester name' },
      { name: 'assignee_email', type: 'string', label: 'Assignee email', description: 'Must be a Gainsight CX user (GET /api/v1/users). An unknown email is rejected with 422 user_mapping_missing.', example: 'sam.carter@gainsightcx.demo' },
      { name: 'tags', type: 'string[]', label: 'Tags', example: ['reporting'] },
      { name: 'opened_at', type: 'datetime', label: 'Opened at' },
      { name: 'resolved_at', type: 'datetime', label: 'Resolved at' },
      { name: 'due_at', type: 'datetime', label: 'Due at' },
      { name: 'product_area_c', type: 'string', label: 'Product area', custom: true, example: 'Reporting' },
      { name: 'sla_breached_c', type: 'boolean', label: 'SLA breached', custom: true },
      { name: 'csat_score_c', type: 'integer', label: 'CSAT (1–5)', custom: true, min: 1, max: 5 },
      { name: 'escalation_level_c', type: 'string', label: 'Escalation level', custom: true, enum: ['none', 'tier1', 'tier2', 'executive'] },
      { name: 'sentiment_c', type: 'string', label: 'Sentiment', custom: true, enum: ['positive', 'neutral', 'negative'] },
    ],
  },
  users: {
    name: 'users',
    singular: 'user',
    label: 'Users',
    description: 'Gainsight CX users: CSMs and support agents. Ticket assignees must be one of these.',
    table: 'users',
    search: ['name', 'email'],
    filters: ['role', 'email'],
    hasExternalId: false,
    fields: [
      ...systemFields,
      { name: 'email', type: 'string', label: 'Email', required: true, example: 'sam.carter@gainsightcx.demo' },
      { name: 'name', type: 'string', label: 'Name', required: true, example: 'Sam Carter' },
      { name: 'role', type: 'string', label: 'Role', enum: ['csm', 'support', 'admin'], example: 'support' },
      { name: 'title', type: 'string', label: 'Title' },
    ],
  },
};

export const OBJECT_NAMES = Object.keys(MODELS) as ObjectName[];

export function getModel(name: string): ObjectDef | undefined {
  return (MODELS as Record<string, ObjectDef>)[name];
}

export function writableFields(model: ObjectDef): FieldDef[] {
  return model.fields.filter((f) => !f.readOnly);
}
