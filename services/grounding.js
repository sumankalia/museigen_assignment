const NEGATING_TERMS = [
  "resolved",
  "closed",
  "nothing further",
  "no outstanding",
  "completed",
];

export const groundCanonicalEntities = (llmResponses, entities) => {
  const groundedEntities = [];

  for (const entity of entities) {
    let unresolvedIssue = null;

    for (const record of entity.sourceRecords) {
      const llmResponse = llmResponses[record.record_id];

      // No model response (e.g. malformed record)
      if (!llmResponse) {
        continue;
      }

      // Model found no unresolved issue
      if (!llmResponse.unresolved_issue) {
        continue;
      }

      // Evidence is required
      if (!llmResponse.evidence) {
        continue;
      }

      const note = (record.note ?? "").toLowerCase();
      const evidence = llmResponse.evidence.toLowerCase();

      // Evidence must exist in the original note
      if (!note.includes(evidence)) {
        continue;
      }

      // Reject if the note explicitly closes/resolves the issue
      const isNegated = NEGATING_TERMS.some((term) => note.includes(term));

      if (isNegated) {
        continue;
      }

      // Grounded successfully
      unresolvedIssue = {
        value: true,
        evidence: llmResponse.evidence,
        provenance: {
          recordId: record.record_id,
          sourceId: record.source_id,
          sourceTier: record.source_tier,
          observedAt: record.observed_at,
        },
      };

      // One confirmed issue is enough for the entity
      break;
    }

    groundedEntities.push({
      ...entity,
      unresolvedIssue,
    });
  }

  return groundedEntities;
};
