import { MODELS, OBJECT_NAMES, type FieldDef, type ObjectDef } from './models';

// Describes the API's objects and fields from the same model definitions that drive validation,
// so the metadata can't drift from what the API actually accepts.

function describeField(f: FieldDef) {
  return {
    name: f.name,
    label: f.label,
    type: f.type,
    custom: !!f.custom,
    required: !!f.required,
    read_only: !!f.readOnly,
    ...(f.description ? { description: f.description } : {}),
    ...(f.enum ? { enum: [...f.enum] } : {}),
    ...(f.min !== undefined ? { min: f.min } : {}),
    ...(f.max !== undefined ? { max: f.max } : {}),
    ...(f.reference ? { reference: { object: f.reference.object, via: f.reference.via } } : {}),
    ...(f.example !== undefined ? { example: f.example } : {}),
  };
}

export function describeObject(m: ObjectDef) {
  const base = `/api/v1/${m.name}`;
  return {
    name: m.name,
    singular: m.singular,
    label: m.label,
    description: m.description,
    upsert_key: m.hasExternalId ? 'external_id' : null,
    endpoints: {
      list: `GET ${base}`,
      create: `POST ${base}`,
      get: `GET ${base}/{id}`,
      delete: `DELETE ${base}/{id}`,
      ...(m.hasExternalId
        ? {
            get_by_external_id: `GET ${base}/external/{external_id}`,
            upsert: `PUT ${base}/external/{external_id}`,
            delete_by_external_id: `DELETE ${base}/external/{external_id}`,
            bulk_upsert: `POST ${base}/bulk`,
          }
        : {}),
      fields: `GET ${base}/fields`,
    },
    filters: m.filters,
    searchable_fields: m.search,
    custom_fields: m.fields.filter((f) => f.custom).map((f) => f.name),
    fields: m.fields.map(describeField),
  };
}

export function describeAll() {
  return {
    api_version: 'v1',
    objects: OBJECT_NAMES.map((n) => describeObject(MODELS[n])),
  };
}
