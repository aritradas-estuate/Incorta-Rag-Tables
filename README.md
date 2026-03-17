# Incorta Fuzzy Table Search Starter

This repository is a small TypeScript starter for finding Incorta physical-schema tables with local fuzzy matching. It reuses the same Incorta Public API v2 patterns already proven in `/Users/aritradas/Documents/Code/PulseOne/Incorta`, but keeps the implementation library-first so you can plug it into scripts, a service layer, or a RAG pipeline.

## What it does

- Connects to Incorta Public API v2 with a PAT or JWT bearer token
- Fetches physical schemas from `POST /incorta/api/v2/{tenant}/schema/list?schemaType=PHYSICAL`
- Fetches schema objects from `POST /incorta/api/v2/{tenant}/schema/{schemaName}/list`
- Builds a local searchable catalog of physical tables/views
- Ranks fuzzy matches with exact, prefix, substring, token-overlap, and edit-distance scoring
- Exposes a small CLI for connection testing, indexing, and searching

## Why the fuzzy search is client-side

Incorta Public API v2 exposes schema inventory and schema-object metadata, which is enough to build table discovery. I did not find an official Incorta endpoint for fuzzy searching physical tables directly. Incorta does appear to have catalog search capabilities, but that is for catalog content such as folders and dashboards, not a substitute for table lookup inside physical schemas.

## Install

```bash
npm install
```

## Environment

Set these environment variables before using the CLI:

```bash
export INCORTA_BASE_URL="https://your-cluster.incorta.com"
export INCORTA_TENANT="default"
export INCORTA_TOKEN="your-pat-or-jwt"
```

## CLI

Test connectivity:

```bash
npm run cli -- test-connection
```

Fetch live metadata and print it:

```bash
npm run cli -- index-tables
```

By default this now prints a short summary and any schema-level warnings instead of dumping the full JSON payload.

Fetch live metadata and save an index file:

```bash
npm run cli -- index-tables --out ./tmp/incorta-index.json
```

Print machine-readable JSON instead:

```bash
npm run cli -- index-tables --json
```

Search live metadata directly:

```bash
npm run cli -- find-tables sales order
```

Search a cached local index:

```bash
npm run cli -- find-tables sales order --index-file ./tmp/incorta-index.json --limit 5
```

## Public API

- `buildIncortaEndpoint(baseUrl, tenantName, path)`
- `collectPhysicalTables(client, options?)`
- `findTables(query, { client })`
- `findTables(query, { tables })`
- `rankTableMatches(records, query, options?)`

Key interfaces:

- `IncortaConnectionConfig`
- `IncortaSchemaRecord`
- `IncortaSchemaObjectRecord`
- `SearchableTableRecord`
- `TableSearchResult`

## Next Step for RAG

The simplest RAG flow is:

1. Run `index-tables` on a schedule or during startup.
2. Use `find-tables` to shortlist the most likely schema objects for a user question.
3. Feed the top results into prompt assembly, SQL generation, or a second retrieval layer that adds column, business-view, or documentation context.

That keeps the first retrieval hop fast and explainable while leaving room for richer business metadata later.

## Context7 follow-up

Context7 is intentionally not part of this implementation path. Once this repo or its documentation is published, the next follow-up would be to register the repository or docs there so the starter can be consumed as an indexed documentation source.
