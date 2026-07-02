import { readFile } from "../helpers/files.js";
import { groundCanonicalEntities } from "../services/grounding.js";
import { buildCanonicalEntities } from "../services/reconciliation.js";

export const getEntities = async (req, res) => {
  const recordsData = await readFile("./data/records.json");

  // reconciliation step 1: build canonical entity profiles
  const { entities } = buildCanonicalEntities(recordsData.records);

  const llmResponses = await readFile("./data/mock_llm_responses.json");

  // grounding step 2: ground canonical entity profiles
  const groundedEntities = groundCanonicalEntities(
    llmResponses.responses,
    entities,
  );

  res.json(
    groundedEntities.map((entity) => ({
      id: entity.id,
      name: entity.name,
      currentStatus: entity.currentStatus.value,
      hasUnresolvedIssue: entity.unresolvedIssue !== null,
    })),
  );
};

export const getEntityById = async (req, res) => {
  const { id } = req.params;

  const recordsData = await readFile("./data/records.json");

  // reconciliation step 1: build canonical entity profiles
  const { entities } = buildCanonicalEntities(recordsData.records);

  const entity = entities.find((entity) => entity.id === id);

  if (!entity) {
    return res.status(404).json({
      message: "Entity not found",
    });
  }

  const llmResponses = await readFile("./data/mock_llm_responses.json");

  // grounding step 2: ground canonical entity profiles
  const groundedEntity =
    groundCanonicalEntities(llmResponses.responses, [entity])[0] ?? null;

  res.json(groundedEntity);
};

export const getEntitiesByUnresolvedIssue = async (req, res) => {
  const recordsData = await readFile("./data/records.json");

  const { entities } = buildCanonicalEntities(recordsData.records);

  const llmResponses = await readFile("./data/mock_llm_responses.json");

  const groundedEntities = groundCanonicalEntities(
    llmResponses.responses,
    entities,
  );

  const unresolvedEntities = groundedEntities.filter(
    (entity) => entity.unresolvedIssue !== null,
  );

  res.json(unresolvedEntities);
};
