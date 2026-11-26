import test from 'node:test';
import assert from 'node:assert/strict';
import schemaCompat from '../index.js';
import { normalizeRequestPayload, normalizeSchema } from '../schema.js';

function functionTool(name, parameters) {
  return { type: 'function', function: { name, parameters } };
}

test('adds required [] without mutating the original payload', () => {
  const parameters = {
    type: 'object',
    properties: { path: { type: 'string' }, limit: { type: 'number' } },
  };
  const payload = { model: 'x', stream: true, tools: [functionTool('ls', parameters)] };
  const result = normalizeRequestPayload(payload);

  assert.equal(result.normalized, 1);
  assert.equal(result.toolsChanged, 1);
  assert.deepEqual(result.value.tools[0].function.parameters.required, []);
  assert.equal(parameters.required, undefined);
  assert.equal(result.value.stream, true);
  assert.strictEqual(normalizeRequestPayload(result.value).value, result.value);
});

test('preserves existing required arrays without copying', () => {
  const payload = {
    tools: [
      functionTool('read', {
        type: 'object',
        properties: { path: { type: 'string' } },
        required: ['path'],
      }),
    ],
  };

  assert.strictEqual(normalizeRequestPayload(payload).value, payload);
  assert.deepEqual(payload.tools[0].function.parameters.required, ['path']);
});

test('normalizes nested schema positions', () => {
  const schema = {
    type: 'object',
    properties: {
      args: { type: 'object', additionalProperties: { type: 'object' } },
      options: { anyOf: [{ type: 'object' }, { type: 'null' }] },
    },
    $defs: { task: { type: 'object' } },
    dependentSchemas: { mode: { properties: { enabled: { type: 'boolean' } } } },
  };
  const result = normalizeSchema(schema);

  assert.equal(result.normalized, 6);
  assert.deepEqual(result.value.required, []);
  assert.deepEqual(result.value.properties.args.required, []);
  assert.deepEqual(result.value.properties.args.additionalProperties.required, []);
  assert.deepEqual(result.value.properties.options.anyOf[0].required, []);
  assert.deepEqual(result.value.$defs.task.required, []);
  assert.deepEqual(result.value.dependentSchemas.mode.required, []);
  assert.equal(schema.required, undefined);
});

test('recognizes object schemas without an exact type: object marker', () => {
  const schema = {
    anyOf: [
      { type: ['object', 'null'], properties: { value: { type: 'string' } } },
      { properties: { value: { type: 'string' } } },
      { patternProperties: { '^x-': { type: 'string' } } },
      { additionalProperties: false },
    ],
  };
  const result = normalizeSchema(schema);

  assert.equal(result.normalized, 4);
  assert.deepEqual(result.value.anyOf[0].required, []);
  assert.deepEqual(result.value.anyOf[1].required, []);
  assert.deepEqual(result.value.anyOf[2].required, []);
  assert.deepEqual(result.value.anyOf[3].required, []);
  assert.equal(schema.anyOf[0].required, undefined);
});

test('replaces a non-array required value on an object schema', () => {
  const schema = {
    type: 'object',
    required: null,
    properties: { value: { type: 'string' } },
  };
  const result = normalizeSchema(schema);

  assert.equal(result.normalized, 1);
  assert.deepEqual(result.value.required, []);
  assert.equal(schema.required, null);
});

test('does not touch non-Chat-Completions tools or unrelated body data', () => {
  const input = {
    tools: [{ type: 'custom', custom: { format: { type: 'object' } } }],
    response_format: { type: 'object' },
    messages: [{ content: { type: 'object' } }],
  };

  assert.strictEqual(normalizeRequestPayload(input).value, input);
});

test('does not traverse examples or defaults', () => {
  const schema = {
    type: 'object',
    required: ['x'],
    properties: {
      x: {
        type: 'string',
        default: { type: 'object' },
        examples: [{ type: 'object' }],
      },
    },
  };

  assert.strictEqual(normalizeSchema(schema).value, schema);
});

test('supports boolean schemas in nested positions', () => {
  const schema = {
    type: 'object',
    properties: {
      ok: true,
      no: false,
      nested: { allOf: [{ type: 'object' }] },
    },
  };
  const result = normalizeSchema(schema);

  assert.deepEqual(result.value.required, []);
  assert.deepEqual(result.value.properties.nested.allOf[0].required, []);
  assert.equal(result.normalized, 2);
});

test('extension wires the provider hook and diagnostics command', () => {
  let requestHandler;
  let command;
  const pi = {
    on(event, handler) {
      assert.equal(event, 'before_provider_request');
      requestHandler = handler;
    },
    registerCommand(name, options) {
      assert.equal(name, 'schema-compat');
      command = options;
    },
  };

  schemaCompat(pi);
  assert.equal(typeof requestHandler, 'function');
  assert.equal(typeof command.handler, 'function');

  assert.equal(requestHandler({ payload: { model: 'x' } }), undefined);

  const patched = requestHandler({
    payload: { tools: [functionTool('ls', { type: 'object', properties: {} })] },
  });
  assert.deepEqual(patched.tools[0].function.parameters.required, []);

  let notification;
  command.handler('', {
    hasUI: true,
    ui: {
      notify(message, level) {
        notification = { message, level };
      },
    },
  });

  assert.deepEqual(notification, {
    message: 'Schema compat: 1/2 requests patched; 1 tools, 1 object schemas normalized.',
    level: 'info',
  });
});
