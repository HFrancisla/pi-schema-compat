# pi-schema-compat

[English](README.md) | [简体中文](README.zh-CN.md)

A small [Pi](https://github.com/earendil-works/pi) extension that fixes `Invalid schema for function '...': null is not of type "array"` errors from OpenAI-compatible gateways that require an explicit `required` array on object schemas.

## What It Does

- Uses Pi's `before_provider_request` hook to normalize Chat Completions tool schemas before HTTP requests are sent.
- Adds `"required": []` to JSON Schema object nodes missing an array-valued `required`, including nested schemas.
- Preserves existing required fields without replacing tools, changing conversations, or logging prompt data.
- Leaves other request formats and unrelated gateway incompatibilities untouched.

## Install

Requires Pi >=1.6.1 and Node.js >=22.19.0:

```bash
pi install npm:@hfrancisla/pi-schema-compat
```

Restart Pi or run `/reload`. The patch then applies automatically to compatible requests.

## Usage

Run `/schema-compat` in Pi to view process-local counters for requests, tools, and normalized schema objects. The extension does not record request bodies or credentials.

## Development

```bash
npm run verify       # Syntax check and tests
npm pack --dry-run   # Inspect publish contents
```

There is no build step or runtime dependency.

## Release

```bash
npm publish --access public
```

MIT License. See [LICENSE](LICENSE).
