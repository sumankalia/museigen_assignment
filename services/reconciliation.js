const VALID_STATUSES = ["active", "dormant", "flagged", "unknown"];
const VALID_SOURCE_TIERS = [1, 2, 3];

function isValidISODate(date) {
  return !Number.isNaN(Date.parse(date));
}

function validateRecords(records) {
  const valid = [];
  const malformed = [];

  for (const record of records) {
    const hasRequiredFields =
      record.entity_id &&
      record.entity_name &&
      record.source_id &&
      record.source_tier != null &&
      record.observed_at &&
      record.status;

    const validTier =
      typeof record.source_tier === "number" &&
      VALID_SOURCE_TIERS.includes(record.source_tier);

    const validStatus = VALID_STATUSES.includes(record.status);

    const validDate = isValidISODate(record.observed_at);

    if (hasRequiredFields && validTier && validStatus && validDate) {
      valid.push(record);
    } else {
      malformed.push(record);
    }
  }

  return { valid, malformed };
}

const getRecordFingerprint = (record) => {
  // Not to include the record_id in the fingerprint
  // as record_id is unique in given dataset
  return JSON.stringify({
    entity_id: record.entity_id,
    entity_name: record.entity_name,
    source_id: record.source_id,
    source_tier: record.source_tier,
    observed_at: record.observed_at,
    status: record.status,
    note: record.note,
  });
};

const removeDuplicates = (records) => {
  const seen = new Set();
  const unique = [];
  const duplicates = [];

  for (const record of records) {
    const fingerprint = getRecordFingerprint(record);

    if (seen.has(fingerprint)) {
      duplicates.push(record);
      continue;
    }

    seen.add(fingerprint);
    unique.push(record);
  }

  return { unique, duplicates };
};

// const aliases = new Map([
//   ["E2b", "E2"],
//   ["E7a", "E7"],
//   ["E8-temp", "E8"],
// ]);

// const getCanonicalEntityId = (record) =>
//   aliases.get(record.entity_id) ?? record.entity_id;

const resolveEntities = (records) => {
  // Group by the provided entity_id.
  // E2 and E2b are intentionally kept separate because the dataset
  // doesn't provide sufficient evidence to safely merge them.

  const entityGroups = new Map();

  for (const record of records) {
    if (!entityGroups.has(record.entity_id)) {
      entityGroups.set(record.entity_id, []);
    }

    entityGroups.get(record.entity_id).push(record);
  }

  return entityGroups;
};

const getAuthoritativeRecord = (records) => {
  let selected = records[0];

  for (let i = 1; i < records.length; i++) {
    const current = records[i];

    const betterTier = current.source_tier < selected.source_tier;

    const newerSameTier =
      current.source_tier === selected.source_tier &&
      new Date(current.observed_at) > new Date(selected.observed_at);

    if (betterTier || newerSameTier) {
      selected = current;
    }
  }

  return selected;
};

const reconcileRecords = (recordGroups, duplicateMap) => {
  const reconciled = [];

  for (const [entityId, records] of recordGroups) {
    const authoritativeRecord = getAuthoritativeRecord(records);

    reconciled.push({
      id: entityId,
      name: authoritativeRecord.entity_name,
      currentStatus: {
        value: authoritativeRecord.status,
        provenance: {
          recordId: authoritativeRecord.record_id,
          sourceId: authoritativeRecord.source_id,
          sourceTier: authoritativeRecord.source_tier,
          observedAt: authoritativeRecord.observed_at,
        },
      },
      unresolvedIssue: null,
      sourceRecords: records,
      duplicatesIgnored: duplicateMap.get(entityId) ?? [],
    });
  }

  return reconciled;
};

const buildDuplicateMap = (duplicates) => {
  const duplicateMap = new Map();

  for (const duplicate of duplicates) {
    if (!duplicateMap.has(duplicate.entity_id)) {
      duplicateMap.set(duplicate.entity_id, []);
    }

    duplicateMap.get(duplicate.entity_id).push(duplicate.record_id);
  }

  return duplicateMap;
};

export const buildCanonicalEntities = (records) => {
  // step 1 Validate malformed data
  const { valid, malformed } = validateRecords(records);

  // step 2 Remove duplicates
  const { unique, duplicates } = removeDuplicates(valid);

  // Step 3 Build duplicate lookup
  const duplicateMap = buildDuplicateMap(duplicates);

  // step 4 Resolve Entities (E2 & E2b)
  const resolvedEntities = resolveEntities(unique);

  // step 5 Reconcile records and build canonical entity profile
  const canonicalEntityProfile = reconcileRecords(
    resolvedEntities,
    duplicateMap,
  );

  return {
    entities: canonicalEntityProfile,
    malformedRecords: malformed.map((r) => r.record_id),
  };
};
