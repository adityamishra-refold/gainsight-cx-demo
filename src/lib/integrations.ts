// Integration settings shared by the Integrations page, its server actions and the
// /api/v1/integrations endpoint the Refold workflows read.

export interface FieldMapping {
  source: string;
  target: string;
  transform?: string;
  editable?: boolean;
}

export interface ZendeskConfig {
  statuses: string[];
  min_priority: 'low' | 'normal' | 'high' | 'urgent';
  link_by: 'requester_email' | 'email_domain';
  sync_since: string | null;
  mappings: FieldMapping[];
}

export const ZENDESK_STATUSES = ['new', 'open', 'pending', 'hold', 'solved', 'closed'] as const;

export const DEFAULT_ZENDESK_MAPPINGS: FieldMapping[] = [
  { source: 'id', target: 'external_id', transform: 'Prefixed: ZD-{id}' },
  { source: 'subject', target: 'subject' },
  { source: 'description', target: 'description' },
  { source: 'status', target: 'status', transform: 'hold → on_hold' },
  { source: 'priority', target: 'priority' },
  { source: 'type', target: 'type' },
  { source: 'via.channel', target: 'channel' },
  { source: 'requester.email', target: 'requester_email', transform: 'Lookup user by requester_id' },
  { source: 'requester.name', target: 'requester_name', transform: 'Lookup user by requester_id' },
  { source: 'assignee.email', target: 'assignee_email', transform: 'Must match a Gainsight CX user' },
  { source: 'tags', target: 'tags' },
  { source: 'created_at', target: 'opened_at' },
  { source: 'due_at', target: 'due_at' },
  { source: 'custom_fields["Product area"]', target: 'product_area_c', editable: true },
  { source: 'satisfaction_rating.score', target: 'csat_score_c', transform: 'good → 5, bad → 1', editable: true },
];

export const DEFAULT_ZENDESK_CONFIG: ZendeskConfig = {
  statuses: ['new', 'open', 'pending', 'hold'],
  min_priority: 'low',
  link_by: 'requester_email',
  sync_since: null,
  mappings: DEFAULT_ZENDESK_MAPPINGS,
};

export function zendeskConfig(raw: unknown): ZendeskConfig {
  const c = (raw && typeof raw === 'object' ? raw : {}) as Partial<ZendeskConfig>;
  return {
    ...DEFAULT_ZENDESK_CONFIG,
    ...c,
    mappings: Array.isArray(c.mappings) && c.mappings.length ? c.mappings : DEFAULT_ZENDESK_MAPPINGS,
  };
}

export const MARKETPLACE = [
  { slug: 'hubspot', name: 'HubSpot', category: 'CRM', color: '#ff7a59', blurb: 'Companies and contacts into Customers and People.' },
  { slug: 'zendesk', name: 'Zendesk', category: 'Support', color: '#03363d', blurb: 'Tickets into Gainsight CX, every minute.' },
  { slug: 'salesforce', name: 'Salesforce', category: 'CRM', color: '#00a1e0', blurb: 'Accounts, contacts and opportunities.' },
  { slug: 'snowflake', name: 'Snowflake', category: 'Data warehouse', color: '#29b5e8', blurb: 'Usage and product data from your warehouse.' },
  { slug: 'jira', name: 'Jira', category: 'Engineering', color: '#2684ff', blurb: 'Escalations and bug status on tickets.' },
  { slug: 'intercom', name: 'Intercom', category: 'Support', color: '#1f8ded', blurb: 'Conversations and user attributes.' },
  { slug: 'slack', name: 'Slack', category: 'Collaboration', color: '#4a154b', blurb: 'Risk alerts to your CS channels.' },
  { slug: 'netsuite', name: 'NetSuite', category: 'ERP', color: '#1b4f8a', blurb: 'Invoices, renewals and billing status.' },
] as const;
