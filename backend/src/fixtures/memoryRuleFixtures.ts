import type {
  MemoryRuleDto,
  MemoryRuleListFilters,
  MemoryRuleMutationRequestDto,
  TrustMetadataDto,
} from "../types/api.js";

const trustNow = "2026-06-04T09:00:00Z";
let memoryRuleCounter = 3;

const trust = (source: string, confidence: number): TrustMetadataDto => ({
  source,
  confidence,
  evidence: [],
  lastChecked: trustNow,
  approvalState: "pending",
});

export const memoryRuleFixtures: MemoryRuleDto[] = [
  {
    id: "R-UX-01",
    projectId: "widefrog",
    title: "Primary Action Placement",
    rule: "Primary action buttons must stay visually stable across workspace screens.",
    scope: "global",
    category: "UX",
    severity: "important",
    linkedFeatureIds: ["f-auth-mfa"],
    includeInContextPacks: ["cp-widefrog-core"],
    includeInContextPacksDefault: true,
    trust: trust("deterministic memory-rule fixture", 93),
    createdAt: "2026-06-02T08:00:00Z",
    updatedAt: "2026-06-02T08:00:00Z",
  },
  {
    id: "R-SEC-02",
    projectId: "widefrog",
    title: "Global API Error Handling",
    rule: "Do not remove explicit API error envelopes from backend read or mock mutation flows.",
    scope: "global",
    category: "Security",
    severity: "do_not_break",
    linkedFeatureIds: ["f-auth-mfa", "f-auth-social"],
    includeInContextPacks: ["cp-widefrog-core"],
    includeInContextPacksDefault: true,
    trust: trust("deterministic memory-rule fixture", 96),
    createdAt: "2026-06-02T08:30:00Z",
    updatedAt: "2026-06-02T08:30:00Z",
  },
];

export const listMemoryRulesForProject = (projectId: string): MemoryRuleDto[] =>
  memoryRuleFixtures.filter((rule) => rule.projectId === projectId);

export const findMemoryRule = (
  projectId: string,
  ruleId: string,
): MemoryRuleDto | undefined =>
  memoryRuleFixtures.find((rule) => rule.projectId === projectId && rule.id === ruleId);

export const applyMemoryRuleFilters = (
  rules: MemoryRuleDto[],
  filters: MemoryRuleListFilters,
): MemoryRuleDto[] =>
  rules.filter((rule) => {
    if (filters.scope?.length && !filters.scope.includes(rule.scope)) return false;
    if (filters.category?.length && !filters.category.includes(rule.category)) {
      return false;
    }
    if (filters.severity?.length && !filters.severity.includes(rule.severity)) {
      return false;
    }
    if (
      filters.includeInContextPacks !== undefined &&
      rule.includeInContextPacksDefault !== filters.includeInContextPacks
    ) {
      return false;
    }
    if (filters.featureId && !rule.linkedFeatureIds.includes(filters.featureId)) {
      return false;
    }
    if (filters.search) {
      const haystack = `${rule.title} ${rule.rule} ${rule.category}`.toLowerCase();
      if (!haystack.includes(filters.search.toLowerCase())) return false;
    }

    return true;
  });

export const createMemoryRule = (
  projectId: string,
  body: MemoryRuleMutationRequestDto & { rule: string },
): MemoryRuleDto => {
  const createdAt = new Date().toISOString();
  const includeDefault = body.includeInContextPacks ?? false;
  const rule: MemoryRuleDto = {
    id: `R-${projectId.toUpperCase()}-${memoryRuleCounter++}`,
    projectId,
    title: body.title?.trim() || body.rule.trim().slice(0, 60),
    rule: body.rule.trim(),
    scope: body.scope ?? "global",
    category: body.category ?? "Technical",
    severity: body.severity ?? "important",
    linkedFeatureIds: body.linkedFeatureIds ?? [],
    includeInContextPacks: [],
    includeInContextPacksDefault: includeDefault,
    trust: {
      source: "deterministic memory-rule create",
      confidence: 78,
      evidence: [],
      lastChecked: createdAt,
      approvalState: "pending",
    },
    createdAt,
    updatedAt: createdAt,
  };

  memoryRuleFixtures.push(rule);
  return rule;
};

export const updateMemoryRule = (
  projectId: string,
  ruleId: string,
  body: MemoryRuleMutationRequestDto,
): MemoryRuleDto | undefined => {
  const rule = findMemoryRule(projectId, ruleId);
  if (!rule) return undefined;

  const updatedAt = new Date().toISOString();
  if (body.title !== undefined) rule.title = body.title.trim();
  if (body.rule !== undefined) rule.rule = body.rule.trim();
  if (body.scope !== undefined) rule.scope = body.scope;
  if (body.category !== undefined) rule.category = body.category;
  if (body.severity !== undefined) rule.severity = body.severity;
  if (body.linkedFeatureIds !== undefined) {
    rule.linkedFeatureIds = body.linkedFeatureIds;
  }
  if (body.includeInContextPacks !== undefined) {
    rule.includeInContextPacksDefault = body.includeInContextPacks;
  }
  rule.updatedAt = updatedAt;
  rule.trust.lastChecked = updatedAt;

  return rule;
};

export const includeMemoryRuleInContextPack = (
  projectId: string,
  ruleId: string,
  contextPackId: string,
): MemoryRuleDto | undefined => {
  const rule = findMemoryRule(projectId, ruleId);
  if (!rule) return undefined;
  if (!rule.includeInContextPacks.includes(contextPackId)) {
    rule.includeInContextPacks.push(contextPackId);
  }
  rule.updatedAt = new Date().toISOString();
  rule.includeInContextPacksDefault = true;
  return rule;
};
