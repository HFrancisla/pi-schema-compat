/**
 * Normalize JSON Schema positions inside OpenAI Chat Completions function tools.
 *
 * Some OpenAI-compatible gateways reject object schemas when `required` is
 * omitted or not an array. Only schema-bearing keywords are traversed so
 * examples, defaults, descriptions, arguments, and unrelated payload fields
 * remain untouched.
 */

const SINGLE_SCHEMA_KEYS = [
  'items',
  'additionalProperties',
  'unevaluatedProperties',
  'unevaluatedItems',
  'propertyNames',
  'contains',
  'not',
  'if',
  'then',
  'else',
  'contentSchema',
];
const SCHEMA_MAP_KEYS = [
  'properties',
  'patternProperties',
  '$defs',
  'dependentSchemas',
];
const SCHEMA_ARRAY_KEYS = ['allOf', 'anyOf', 'oneOf', 'prefixItems'];
const OBJECT_SCHEMA_KEYS = [
  'properties',
  'patternProperties',
  'additionalProperties',
  'unevaluatedProperties',
  'propertyNames',
  'dependentRequired',
  'dependentSchemas',
  'minProperties',
  'maxProperties',
];

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isObjectSchema(schema) {
  const { type } = schema;
  return type === 'object'
    || (Array.isArray(type) && type.includes('object'))
    || OBJECT_SCHEMA_KEYS.some((key) => Object.hasOwn(schema, key));
}

/** Return { value, normalized }. Changes are immutable and idempotent. */
export function normalizeSchema(schema, ancestors = new WeakSet()) {
  if (!isRecord(schema) || ancestors.has(schema)) {
    return { value: schema, normalized: 0 };
  }

  ancestors.add(schema);
  let result = schema;
  let normalized = 0;

  const setIfChanged = (key, next) => {
    if (next === schema[key]) return;
    if (result === schema) result = { ...schema };
    result[key] = next;
  };

  try {
    for (const key of SINGLE_SCHEMA_KEYS) {
      const current = schema[key];
      if (!isRecord(current)) continue;

      const nested = normalizeSchema(current, ancestors);
      setIfChanged(key, nested.value);
      normalized += nested.normalized;
    }

    for (const key of SCHEMA_ARRAY_KEYS) {
      const current = schema[key];
      if (!Array.isArray(current)) continue;

      let updated;
      for (let index = 0; index < current.length; index += 1) {
        const nested = normalizeSchema(current[index], ancestors);
        if (nested.value !== current[index]) {
          if (!updated) updated = current.slice();
          updated[index] = nested.value;
        }
        normalized += nested.normalized;
      }

      if (updated) setIfChanged(key, updated);
    }

    for (const key of SCHEMA_MAP_KEYS) {
      const current = schema[key];
      if (!isRecord(current)) continue;

      let updated;
      for (const [name, child] of Object.entries(current)) {
        const nested = normalizeSchema(child, ancestors);
        if (nested.value !== child) {
          if (!updated) updated = { ...current };
          updated[name] = nested.value;
        }
        normalized += nested.normalized;
      }

      if (updated) setIfChanged(key, updated);
    }

    if (isObjectSchema(schema) && !Array.isArray(schema.required)) {
      if (result === schema) result = { ...schema };
      result.required = [];
      normalized += 1;
    }

    return { value: result, normalized };
  } finally {
    ancestors.delete(schema);
  }
}

/**
 * Only touch OpenAI Chat Completions-shaped tools[].function.parameters.
 * Return the original payload reference when there is nothing to change.
 */
export function normalizeRequestPayload(payload) {
  if (!isRecord(payload) || !Array.isArray(payload.tools)) {
    return { value: payload, normalized: 0, toolsChanged: 0 };
  }

  let updatedTools;
  let normalized = 0;
  let toolsChanged = 0;

  for (let index = 0; index < payload.tools.length; index += 1) {
    const tool = payload.tools[index];
    if (!isRecord(tool) || tool.type !== 'function' || !isRecord(tool.function)) continue;
    if (!isRecord(tool.function.parameters)) continue;

    const nested = normalizeSchema(tool.function.parameters);
    if (nested.value === tool.function.parameters) continue;

    if (!updatedTools) updatedTools = payload.tools.slice();
    updatedTools[index] = {
      ...tool,
      function: { ...tool.function, parameters: nested.value },
    };
    normalized += nested.normalized;
    toolsChanged += 1;
  }

  return updatedTools
    ? { value: { ...payload, tools: updatedTools }, normalized, toolsChanged }
    : { value: payload, normalized: 0, toolsChanged: 0 };
}
