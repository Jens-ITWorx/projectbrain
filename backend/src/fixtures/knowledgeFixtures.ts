import type {
  KnowledgeItemDto,
  KnowledgeListFilters,
  KnowledgeMutationRequestDto,
  TrustMetadataDto,
} from "../types/api.js";

const trustNow = "2026-06-04T09:00:00Z";
let knowledgeCounter = 3;

const trust = (source: string, confidence: number): TrustMetadataDto => ({
  source,
  confidence,
  evidence: [],
  lastChecked: trustNow,
  approvalState: "pending",
});

export const knowledgeFixtures: KnowledgeItemDto[] = [
  {
    id: "kn-wide-01",
    projectId: "widefrog",
    title: "Auth fallback evidence policy",
    category: "Technical",
    content:
      "Authentication fallback changes need evidence that both success and failure API states are handled.",
    linkedFeatureIds: ["f-auth-mfa"],
    source: "fixture-analysis",
    confidence: 90,
    includeInContextPacks: ["cp-widefrog-core"],
    trust: trust("deterministic knowledge fixture", 90),
    createdAt: "2026-06-03T15:00:00Z",
    updatedAt: "2026-06-03T15:00:00Z",
  },
  {
    id: "kn-wide-02",
    projectId: "widefrog",
    title: "Context pack prompt boundary",
    category: "Workflow",
    content:
      "Generated prompts must state when context comes from a context pack and must preserve uncertainty.",
    linkedFeatureIds: [],
    source: "manual",
    confidence: 84,
    includeInContextPacks: [],
    trust: trust("deterministic knowledge fixture", 84),
    createdAt: "2026-06-03T16:00:00Z",
    updatedAt: "2026-06-03T16:00:00Z",
  },
];

export const listKnowledgeForProject = (projectId: string): KnowledgeItemDto[] =>
  knowledgeFixtures.filter((knowledge) => knowledge.projectId === projectId);

export const findKnowledge = (
  projectId: string,
  knowledgeId: string,
): KnowledgeItemDto | undefined =>
  knowledgeFixtures.find(
    (knowledge) => knowledge.projectId === projectId && knowledge.id === knowledgeId,
  );

export const applyKnowledgeFilters = (
  items: KnowledgeItemDto[],
  filters: KnowledgeListFilters,
): KnowledgeItemDto[] =>
  items.filter((item) => {
    if (filters.category?.length && !filters.category.includes(item.category)) {
      return false;
    }
    if (filters.featureId && !item.linkedFeatureIds.includes(filters.featureId)) {
      return false;
    }
    if (filters.source?.length && !filters.source.includes(item.source)) {
      return false;
    }
    if (filters.confidence !== undefined && item.confidence !== filters.confidence) {
      return false;
    }
    if (filters.search) {
      const haystack = `${item.title} ${item.content} ${item.category}`.toLowerCase();
      if (!haystack.includes(filters.search.toLowerCase())) return false;
    }

    return true;
  });

export const createKnowledge = (
  projectId: string,
  body: KnowledgeMutationRequestDto & { title: string; content: string },
): KnowledgeItemDto => {
  const createdAt = new Date().toISOString();
  const confidence = body.confidence ?? 75;
  const item: KnowledgeItemDto = {
    id: `kn-${projectId}-${knowledgeCounter++}`,
    projectId,
    title: body.title.trim(),
    category: body.category?.trim() || "Technical",
    content: body.content.trim(),
    linkedFeatureIds: body.linkedFeatureIds ?? [],
    source: body.source?.trim() || "manual",
    confidence,
    includeInContextPacks: [],
    trust: {
      source: "deterministic knowledge create",
      confidence,
      evidence: [],
      lastChecked: createdAt,
      approvalState: "pending",
    },
    createdAt,
    updatedAt: createdAt,
  };

  knowledgeFixtures.push(item);
  return item;
};

export const updateKnowledge = (
  projectId: string,
  knowledgeId: string,
  body: KnowledgeMutationRequestDto,
): KnowledgeItemDto | undefined => {
  const item = findKnowledge(projectId, knowledgeId);
  if (!item) return undefined;

  const updatedAt = new Date().toISOString();
  if (body.title !== undefined) item.title = body.title.trim();
  if (body.category !== undefined) item.category = body.category.trim();
  if (body.content !== undefined) item.content = body.content.trim();
  if (body.linkedFeatureIds !== undefined) {
    item.linkedFeatureIds = body.linkedFeatureIds;
  }
  if (body.source !== undefined) item.source = body.source.trim();
  if (body.confidence !== undefined) {
    item.confidence = body.confidence;
    item.trust.confidence = body.confidence;
  }
  item.updatedAt = updatedAt;
  item.trust.lastChecked = updatedAt;

  return item;
};

export const includeKnowledgeInContextPack = (
  projectId: string,
  knowledgeId: string,
  contextPackId: string,
): KnowledgeItemDto | undefined => {
  const item = findKnowledge(projectId, knowledgeId);
  if (!item) return undefined;
  if (!item.includeInContextPacks.includes(contextPackId)) {
    item.includeInContextPacks.push(contextPackId);
  }
  item.updatedAt = new Date().toISOString();
  return item;
};
