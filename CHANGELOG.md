# Changelog

## 0.2.0 (2026-11-26)

- Align the supported runtime baseline with Pi 1.6.1 and Node.js 22.19.0.
- Normalize object schemas expressed through object type unions or object-specific keywords.
- Cover the extension hook and diagnostics command with automated tests.
- Remove stale validation-document references and obsolete draft schema traversal keys.

## 0.1.0 (2026-10-14)

- Normalize missing `required` arrays in outgoing OpenAI Chat Completions function tool JSON Schemas.
- Recursively handle nested object schemas while preserving existing constraints.
- Add `/schema-compat` process-local diagnostics without logging request content.
- Add unit and strict mock-gateway integration verification.
