# Reconciliation source data and grounding against LLM's response

A small Node.js service that reconciles messy entity records and grounds LLM-derived unresolved-issue signals against source notes.

## Prerequisites

- Node.js 18+

## Setup

```bash
npm install
```

## Run

```bash
npm start
```

Server runs at `http://localhost:3000`.

## API

### List entities

```bash
curl http://localhost:3000/entities
```

Returns `id`, `name`, `currentStatus`, and `hasUnresolvedIssue` for each entity.

### Get one entity (full profile)

```bash
curl http://localhost:3000/entities/E1
```

Returns the full reconciled profile with provenance, `sourceRecords`, and `unresolvedIssue`.

### Entities with grounded unresolved issues

```bash
curl http://localhost:3000/entities/grounded/unresolved
```

Returns full profiles for entities where a model claim was verified against the source note.

## Project structure

```
data/                  # records.json and mock_llm_responses.json
services/
  reconciliation.js    # validate, dedupe, reconcile
  grounding.js         # verify model outputs against notes
controllers/           # HTTP handlers
routes/                # Express routes
DECISIONS.md           # design decisions and tradeoffs
```

## Notes

- Malformed records are excluded during reconciliation and do not crash the service.
- See `DECISIONS.md` for reconciliation, grounding, and API design choices.
