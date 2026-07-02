# Decision Log — Museigen Take-Home

## Overview

This service ingests messy records from `records.json`, reconciles one profile per entity, grounds LLM-derived unresolved-issue signals against source notes, and exposes the result over HTTP. The pipeline is: **validate → dedupe → group → reconcile → ground**.

Language: Node.js. No database — JSON files are read on each request.

---

## AI tools

- **ChatGPT** — discussed approach, pipeline steps, and design tradeoffs before/during implementation.
- **Cursor** — assisted with small refactorings and code completion during implementation.

AI tools were used primarily for discussing approaches, reviewing implementation ideas, and challenging design decisions. The final implementation and all architectural decisions are understood and can be explained during the walkthrough.

---

## HTTP API

Base path: `/entities`

| Endpoint                            | Purpose                                   | Response shape                                                                                                          |
| ----------------------------------- | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `GET /entities`                     | List all reconciled entities              | Summary: `id`, `name`, `currentStatus` (string), `hasUnresolvedIssue` (boolean)                                         |
| `GET /entities/:id`                 | Full profile for one entity               | Complete grounded profile including provenance, `sourceRecords`, `duplicatesIgnored`, and `unresolvedIssue` (or `null`) |
| `GET /entities/grounded/unresolved` | Entities with a grounded unresolved issue | Full grounded profiles (not the list summary)                                                                           |

**Why two response shapes:** The list endpoint answers “what entities exist and do any have issues?” without shipping full provenance. The detail and unresolved endpoints return everything needed to audit where each value came from.

**Unresolved filter:** Implemented as a dedicated route (`/grounded/unresolved`) rather than a query parameter. The path makes explicit that results are grounded issues only, not raw model claims. Either a dedicated route or a query parameter satisfies the assignment.

**404:** Unknown entity IDs return `404` with a short message.

**Tradeoff:** Each request rebuilds the canonical entities from the JSON inputs before serving the response. Acceptable for this exercise; production would cache or persist reconciled profiles.

---

## Entity resolution (E2 / E2b)

**Decision:** Entity IDs are treated as canonical. Similar IDs (e.g. `E2` and `E2b`) are **not** merged.

**Why:** Names are similar (“Vega Components” vs “Vega Components Pvt Ltd”) but IDs differ, sources differ, and the dataset does not provide hard evidence they are the same legal entity. Merging on naming alone risks combining distinct entities. A commented alias map (`E2b` → `E2`) shows merge could be added later with curated rules.

---

## Reconciliation policy

**Decision:** For structured fields (e.g. `currentStatus`), pick the record with the **lowest `source_tier`** (1 = most authoritative). Tie-break on **newest `observed_at`**.

**Why:** Trusted sources should win over newer but lower-confidence data. Example: E1 stays `active` from tier 1 even though a tier 3 record is `flagged`.

**Canonical entity profile:** Reconciliation produces a single canonical entity profile before grounding. Grounding enriches that profile but never changes the reconciled structured fields.

**Duplicate detection:** Fingerprints compare all business fields **except `record_id`**, since IDs are unique identifiers, not content. Duplicates are tracked per entity in `duplicatesIgnored`.

**Malformed records:** Records missing required fields or with invalid `source_tier`, `status`, or `observed_at` are excluded from reconciliation. Their `record_id`s are collected separately. No automatic repair — avoids polluting canonical profiles. The malformed record (`R-010`) is excluded before reconciliation, so no grounding is attempted for it.

---

## `currentStatus` vs `unresolvedIssue`

**Decision:** These are **independent**.

- `currentStatus` — reconciled structured field (authority → recency).
- `unresolvedIssue` — AI-derived signal, independently grounded against the original note.

A lower-authority source may still contain valid evidence of an unresolved issue without overriding authoritative status. Separating them avoids conflating record reconciliation with issue detection.

On the list endpoint, `hasUnresolvedIssue` is `true` when `unresolvedIssue !== null` after grounding.

---

## Grounding policy

**Decision:** Only **positive** model outputs (`unresolved_issue: true`) can produce a grounded issue. Records without a model response are skipped, and the service does not infer new issues directly from raw notes when the model reports `false`.

**Checks before accepting a model claim:**

1. Model response exists for the record.
2. `unresolved_issue` is `true` and `evidence` is present.
3. Evidence appears in the record note (case-insensitive), and the surrounding note does not explicitly contradict the model's claim (for example, using phrases such as "resolved" or "closed").

**Aggregation:** Stop at the **first** grounded issue per entity. The assignment requires determining whether an entity has an unresolved issue, rather than collecting or ranking multiple issues. Once a grounded issue is found, additional matches would not change the entity-level result.

**Negating terms:** Derived from the dataset — E4 (“resolved and closed”) and E5 (“nothing further to report”) contradict model claims. Generalized into a small phrase list rather than full NLP.

**Examples:**

- **E4:** Model claims issue; note says resolved/closed → rejected.
- **E7 (R-013):** The model reports `unresolved_issue: false`. The grounding layer validates positive model outputs only and therefore does not infer a new issue directly from the note. This keeps grounding as a verifier rather than a replacement for the model.

---

## Persistence

**Decision:** Rebuild canonical entities from JSON on each request.

**Why:** Simple and deterministic for an offline exercise. Production would persist reconciled entities and apply incremental updates as new records arrive.

---

## With more time

1. **Tests** — Grounding edge cases (E4 negation, hallucinated evidence, missing mock responses) and API routes (404, `/grounded/unresolved` filter).
2. **Model client abstraction** — `GroundingProvider` / `LLMClient` interface so mock JSON swaps for a real `extract_unresolved_issue(note)` without changing business logic.
3. **Semantic grounding** — Replace phrase matching and negation heuristics with a contradiction/entailment or semantic verification step.
4. **Shared pipeline** — Extract reconciliation and grounding into a reusable service to avoid duplicate processing logic across controllers.

---

## Dataset scope

Optimized for the provided offline dataset. Does not address incremental updates, concurrent writes, or distributed reconciliation.

The implementation intentionally prioritizes correctness, explainability, and traceability over optimization, which best matches the goals of the exercise.
