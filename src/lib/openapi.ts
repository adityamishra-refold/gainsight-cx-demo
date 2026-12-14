// Builds the OpenAPI 3.0 spec from models.ts. Served at /openapi.json; used to build
// the Refold universal connector.
import { MODELS, OBJECT_NAMES, type FieldDef, type ObjectDef } from './models';

function schemaFor(f: FieldDef): Record<string, unknown> {
  const s: Record<string, unknown> = {};
  switch (f.type) {
    case 'string':
    case 'text':
      s.type = 'string';
      if (f.name.endsWith('email')) s.format = 'email';
      break;
    case 'uuid':
      s.type = 'string';
      s.format = 'uuid';
      break;
    case 'integer':
      s.type = 'integer';
      break;
    case 'number':
      s.type = 'number';
      break;
    case 'boolean':
      s.type = 'boolean';
      break;
    case 'date':
      s.type = 'string';
      s.format = 'date';
      break;
    case 'datetime':
      s.type = 'string';
      s.format = 'date-time';
      break;
    case 'string[]':
      s.type = 'array';
      s.items = { type: 'string' };
      break;
  }
  if (f.enum) s.enum = [...f.enum];
  if (f.min !== undefined) s.minimum = f.min;
  if (f.max !== undefined) s.maximum = f.max;
  const desc = [f.label, f.custom ? '(custom field)' : '', f.description ?? ''].filter(Boolean).join(' ');
  if (desc) s.description = desc;
  if (f.readOnly) s.readOnly = true;
  if (f.custom) s['x-custom-field'] = true;
  if (f.example !== undefined) s.example = f.example;
  if (!f.required && !f.readOnly) s.nullable = true;
  return s;
}

function pascal(s: string) {
  return s.replace(/(^|_)(\w)/g, (_, __, c: string) => c.toUpperCase());
}

function objectSchemas(m: ObjectDef) {
  const name = pascal(m.singular);
  const props = Object.fromEntries(m.fields.map((f) => [f.name, schemaFor(f)]));
  const inputProps = Object.fromEntries(m.fields.filter((f) => !f.readOnly).map((f) => [f.name, schemaFor(f)]));
  return {
    [name]: { type: 'object', description: m.description, 'x-custom-fields': m.fields.filter((f) => f.custom).map((f) => f.name), properties: props },
    [`${name}Input`]: {
      type: 'object',
      required: m.fields.filter((f) => f.required).map((f) => f.name),
      properties: inputProps,
    },
    [`${name}Update`]: { type: 'object', description: 'Partial update: send only the fields to change.', properties: inputProps },
    [`${name}List`]: {
      type: 'object',
      properties: {
        data: { type: 'array', items: { $ref: `#/components/schemas/${name}` } },
        page: { type: 'integer' },
        limit: { type: 'integer' },
        total: { type: 'integer' },
        has_more: { type: 'boolean' },
        next_page: { type: 'integer', nullable: true },
      },
    },
  };
}

const errorResponse = (description: string) => ({
  description,
  content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
});

function paths(m: ObjectDef) {
  const name = pascal(m.singular);
  const ref = (s: string) => ({ $ref: `#/components/schemas/${s}` });
  const json = (s: string) => ({ 'application/json': { schema: ref(s) } });
  const tag = [m.label];
  const filterParams = [...(m.hasExternalId ? ['external_id', 'source'] : []), ...m.filters].map((p) => ({
    name: p,
    in: 'query',
    required: false,
    schema: { type: 'string' },
    description: `Exact match on ${p}.`,
  }));
  const idParam = { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } };
  const extParam = { name: 'external_id', in: 'path', required: true, schema: { type: 'string' }, description: 'The id in the source system.' };
  const writeErrors = {
    '401': errorResponse('Missing or invalid API key'),
    '422': errorResponse(
      'Validation failed. error.code is the reason when there is one: missing_required_field, invalid_enum_value, invalid_date_format, invalid_datetime_format, invalid_email, out_of_range, reference_not_found, user_mapping_missing; otherwise validation_failed with one entry per field in error.details.',
    ),
  };

  const out: Record<string, unknown> = {
    [`/api/v1/${m.name}`]: {
      get: {
        tags: tag,
        operationId: `list${pascal(m.name)}`,
        summary: `List ${m.name}`,
        description: `Paginated, newest update first. Use updated_since for delta syncs.`,
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 200, default: 50 } },
          { name: 'q', in: 'query', schema: { type: 'string' }, description: `Search ${m.search.join(', ')}.` },
          { name: 'updated_since', in: 'query', schema: { type: 'string', format: 'date-time' }, description: 'Only records updated at or after this time.' },
          { name: 'sort', in: 'query', schema: { type: 'string', default: '-updated_at' }, description: 'Field name; prefix with - for descending.' },
          ...filterParams,
        ],
        responses: { '200': { description: 'A page of records', content: json(`${name}List`) }, '401': errorResponse('Missing or invalid API key') },
      },
      post: {
        tags: tag,
        operationId: `create${name}`,
        summary: `Create a ${m.singular}`,
        requestBody: { required: true, content: json(`${name}Input`) },
        responses: {
          '201': { description: 'Created', content: json(name) },
          '409': errorResponse('external_id already exists: use the upsert endpoint'),
          ...writeErrors,
        },
      },
    },
    [`/api/v1/${m.name}/{id}`]: {
      parameters: [idParam],
      get: { tags: tag, operationId: `get${name}`, summary: `Get a ${m.singular}`, responses: { '200': { description: 'The record', content: json(name) }, '404': errorResponse('Not found') } },
      patch: {
        tags: tag,
        operationId: `update${name}`,
        summary: `Update a ${m.singular}`,
        requestBody: { required: true, content: json(`${name}Update`) },
        responses: { '200': { description: 'Updated', content: json(name) }, '404': errorResponse('Not found'), ...writeErrors },
      },
      delete: {
        tags: tag,
        operationId: `delete${name}`,
        summary: `Delete a ${m.singular}`,
        responses: { '200': { description: 'Deleted', content: { 'application/json': { schema: { type: 'object', properties: { id: { type: 'string' }, deleted: { type: 'boolean' } } } } } }, '404': errorResponse('Not found') },
      },
    },
  };

  if (m.hasExternalId) {
    out[`/api/v1/${m.name}/external/{external_id}`] = {
      parameters: [extParam],
      get: { tags: tag, operationId: `get${name}ByExternalId`, summary: `Get a ${m.singular} by its source-system id`, responses: { '200': { description: 'The record', content: json(name) }, '404': errorResponse('Not found') } },
      put: {
        tags: tag,
        operationId: `upsert${name}`,
        summary: `Upsert a ${m.singular} by its source-system id`,
        description: 'Idempotent. Creates the record (201) or updates it (200). The X-Upsert-Result header is created, updated or unchanged. Only the fields you send are written.',
        requestBody: { required: true, content: json(`${name}Update`) },
        responses: {
          '200': { description: 'Updated or unchanged', headers: { 'X-Upsert-Result': { schema: { type: 'string', enum: ['updated', 'unchanged'] } } }, content: json(name) },
          '201': { description: 'Created', headers: { 'X-Upsert-Result': { schema: { type: 'string', enum: ['created'] } } }, content: json(name) },
          ...writeErrors,
        },
      },
      delete: { tags: tag, operationId: `delete${name}ByExternalId`, summary: `Delete a ${m.singular} by its source-system id`, responses: { '200': { description: 'Deleted' }, '404': errorResponse('Not found') } },
    };
    out[`/api/v1/${m.name}/fields`] = {
      get: {
        tags: tag,
        operationId: `list${name}Fields`,
        summary: `List the writable ${m.singular} fields (standard and custom)`,
        description: 'Field catalogue for mapping UIs. `options` is a ready-made [{name, value}] list for a Refold data source.',
        responses: {
          '200': {
            description: 'Fields',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    object: { type: 'string' },
                    fields: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          name: { type: 'string' },
                          label: { type: 'string' },
                          type: { type: 'string' },
                          custom: { type: 'boolean' },
                          required: { type: 'boolean' },
                          enum: { type: 'array', items: { type: 'string' } },
                          description: { type: 'string' },
                        },
                      },
                    },
                    options: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, value: { type: 'string' } } } },
                  },
                },
              },
            },
          },
          '401': errorResponse('Missing or invalid API key'),
        },
      },
    };
    out[`/api/v1/${m.name}/bulk`] = {
      post: {
        tags: tag,
        operationId: `bulkUpsert${pascal(m.name)}`,
        summary: `Bulk upsert ${m.name} (up to 1000)`,
        description: 'Upserts on external_id; records without one are inserted. Returns a result per record, so one bad record never fails the batch. 422 only when every record failed.',
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { type: 'object', required: ['records'], properties: { records: { type: 'array', maxItems: 1000, items: ref(`${name}Input`) } } } } },
        },
        responses: { '200': { description: 'Per-record results', content: { 'application/json': { schema: ref('BulkResult') } } }, '422': errorResponse('Every record failed'), '401': errorResponse('Missing or invalid API key') },
      },
    };
  }
  return out;
}

export function buildOpenApi(baseUrl: string) {
  const models = OBJECT_NAMES.map((n) => MODELS[n]);
  return {
    openapi: '3.0.3',
    info: {
      title: 'Gainsight CX API',
      version: '1.0.0',
      description:
        'REST API of the Gainsight CX demo sandbox: accounts, contacts, tickets and users. Authenticate with the X-API-Key header. Custom fields end in _c. Every synced object carries external_id (its id in the source system) and source; upsert with PUT /api/v1/{object}/external/{external_id} or POST /api/v1/{object}/bulk.',
    },
    servers: [{ url: baseUrl }],
    security: [{ ApiKeyAuth: [] }],
    tags: models.map((m) => ({ name: m.label, description: m.description })).concat([{ name: 'Meta', description: 'Connection test and metadata' }]),
    paths: {
      '/api/v1/me': {
        get: {
          tags: ['Meta'],
          operationId: 'getMe',
          summary: 'Test the connection',
          description: 'Returns the tenant and record counts if the API key is valid.',
          responses: { '200': { description: 'OK' }, '401': errorResponse('Missing or invalid API key') },
        },
      },
      '/api/v1/metadata': {
        get: {
          tags: ['Meta'],
          operationId: 'getMetadata',
          summary: 'Describe every object and field',
          description:
            'Objects with their endpoints, upsert key, filters and every field (standard, custom `_c` and read-only) with type, label, required, enum, min/max and references.',
          responses: { '200': { description: 'Metadata', content: { 'application/json': { schema: { $ref: '#/components/schemas/Metadata' } } } }, '401': errorResponse('Missing or invalid API key') },
        },
      },
      '/api/v1/metadata/{object}': {
        get: {
          tags: ['Meta'],
          operationId: 'getObjectMetadata',
          summary: 'Describe one object and its fields',
          parameters: [{ name: 'object', in: 'path', required: true, schema: { type: 'string', enum: models.map((m) => m.name) } }],
          responses: {
            '200': { description: 'Object metadata', content: { 'application/json': { schema: { $ref: '#/components/schemas/ObjectMetadata' } } } },
            '401': errorResponse('Missing or invalid API key'),
            '404': errorResponse('Unknown object'),
          },
        },
      },
      ...Object.assign({}, ...models.map(paths)),
    },
    components: {
      securitySchemes: { ApiKeyAuth: { type: 'apiKey', in: 'header', name: 'X-API-Key' } },
      schemas: {
        ...Object.assign({}, ...models.map(objectSchemas)),
        FieldMetadata: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            label: { type: 'string' },
            type: { type: 'string', enum: ['string', 'text', 'integer', 'number', 'boolean', 'date', 'datetime', 'string[]', 'uuid'] },
            custom: { type: 'boolean' },
            required: { type: 'boolean' },
            read_only: { type: 'boolean' },
            description: { type: 'string' },
            enum: { type: 'array', items: { type: 'string' } },
            min: { type: 'number' },
            max: { type: 'number' },
            reference: { type: 'object', properties: { object: { type: 'string' }, via: { type: 'string', enum: ['id', 'external_id'] } } },
            example: {},
          },
        },
        ObjectMetadata: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            singular: { type: 'string' },
            label: { type: 'string' },
            description: { type: 'string' },
            upsert_key: { type: 'string', nullable: true },
            endpoints: { type: 'object', additionalProperties: { type: 'string' } },
            filters: { type: 'array', items: { type: 'string' } },
            searchable_fields: { type: 'array', items: { type: 'string' } },
            custom_fields: { type: 'array', items: { type: 'string' } },
            fields: { type: 'array', items: { $ref: '#/components/schemas/FieldMetadata' } },
          },
        },
        Metadata: {
          type: 'object',
          properties: { api_version: { type: 'string' }, objects: { type: 'array', items: { $ref: '#/components/schemas/ObjectMetadata' } } },
        },
        Error: {
          type: 'object',
          properties: {
            error: {
              type: 'object',
              properties: {
                code: { type: 'string', example: 'missing_required_field' },
                message: { type: 'string' },
                details: {
                  type: 'array',
                  items: { type: 'object', properties: { field: { type: 'string' }, code: { type: 'string' }, message: { type: 'string' } } },
                },
              },
            },
          },
        },
        BulkResult: {
          type: 'object',
          properties: {
            summary: {
              type: 'object',
              properties: { received: { type: 'integer' }, created: { type: 'integer' }, updated: { type: 'integer' }, unchanged: { type: 'integer' }, failed: { type: 'integer' } },
            },
            results: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  index: { type: 'integer' },
                  external_id: { type: 'string', nullable: true },
                  id: { type: 'string', nullable: true },
                  result: { type: 'string', enum: ['created', 'updated', 'unchanged', 'failed'] },
                  error: { type: 'object', nullable: true, properties: { code: { type: 'string' }, message: { type: 'string' } } },
                },
              },
            },
          },
        },
      },
    },
  };
}
