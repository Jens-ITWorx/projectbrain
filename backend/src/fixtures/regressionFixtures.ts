import type {
  ConvertRegressionRuleSeverity,
  CreateRegressionRequestDto,
  RegressionListFilters,
  RegressionMemoryDto,
  RegressionRuleDto,
  RegressionSeverity,
  TrustMetadataDto,
} from "../types/api.js";

const trustNow = "2026-06-04T09:00:00Z";

const trust = (confidence: number): TrustMetadataDto => ({
  source: "deterministic regression fixture",
  confidence,
  evidence: [],
  lastChecked: trustNow,
  approvalState: "pending",
});

let regressionCounter = 2;
let ruleCounter = 1;

export const regressionFixtures: RegressionMemoryDto[] = [
  {
    id: "rm-wide-01",
    projectId: "widefrog",
    title: "Streaming queue telemetry fallback regression",
    description:
      "Telemetry timing can drift when fallback queue handling changes.",
    affectedFeatureIds: ["f-auth-mfa", "f-auth-social"],
    firstSeen: "2026-06-01T08:30:00Z",
    timesOccurred: 3,
    typicalCause:
      "Incomplete telemetry update in fallback code path after architecture refactor.",
    preventionRule: "Global API Error Handling",
    linkedBuildIds: ["build-wide-01"],
    severity: "medium",
    status: "watch",
    includeInContextPacks: ["cp-widefrog-core"],
    trust: trust(91),
  },
];

export const regressionRuleFixtures: RegressionRuleDto[] = [];

export const listRegressionsForProject = (
  projectId: string,
): RegressionMemoryDto[] =>
  regressionFixtures.filter((regression) => regression.projectId === projectId);

export const findRegression = (
  projectId: string,
  regressionId: string,
): RegressionMemoryDto | undefined =>
  regressionFixtures.find(
    (regression) =>
      regression.projectId === projectId && regression.id === regressionId,
  );

export const applyRegressionFilters = (
  regressions: RegressionMemoryDto[],
  filters: RegressionListFilters,
): RegressionMemoryDto[] =>
  regressions.filter((regression) => {
    if (filters.status?.length && !filters.status.includes(regression.status)) {
      return false;
    }
    if (
      filters.featureId &&
      !regression.affectedFeatureIds.includes(filters.featureId)
    ) {
      return false;
    }
    if (
      filters.severity?.length &&
      !filters.severity.includes(regression.severity)
    ) {
      return false;
    }
    if (
      filters.timesOccurredMin !== undefined &&
      regression.timesOccurred < filters.timesOccurredMin
    ) {
      return false;
    }
    if (
      filters.timesOccurredMax !== undefined &&
      regression.timesOccurred > filters.timesOccurredMax
    ) {
      return false;
    }

    return true;
  });

export const createRegression = (
  projectId: string,
  body: CreateRegressionRequestDto,
): RegressionMemoryDto => {
  const createdAt = new Date().toISOString();
  const regression: RegressionMemoryDto = {
    id: `rm-${projectId}-${regressionCounter++}`,
    projectId,
    title: body.title.trim(),
    description: body.description,
    affectedFeatureIds: body.affectedFeatureIds ?? [],
    firstSeen: createdAt,
    timesOccurred: 1,
    typicalCause: body.typicalCause?.trim() || "Fixture-created regression cause.",
    preventionRule:
      body.preventionRule?.trim() || "Add deterministic prevention rule.",
    linkedBuildIds: [],
    severity: body.severity ?? "medium",
    status: "active",
    includeInContextPackStatus: "not_in_pack",
    trust: {
      source: "deterministic regression create",
      confidence: 76,
      evidence: [],
      lastChecked: createdAt,
      approvalState: "pending",
    },
  };

  regressionFixtures.push(regression);
  return regression;
};

export const convertRegressionToRule = (
  projectId: string,
  regressionId: string,
  ruleTitle?: string,
  severity?: ConvertRegressionRuleSeverity,
): { createdRule: RegressionRuleDto } | undefined => {
  const regression = findRegression(projectId, regressionId);
  if (!regression) return undefined;

  const createdAt = new Date().toISOString();
  const createdRule: RegressionRuleDto = {
    id: `rule-${projectId}-${ruleCounter++}`,
    projectId,
    regressionId,
    title: ruleTitle?.trim() || regression.preventionRule,
    severity: severity ?? toRuleSeverity(regression.severity),
    source: "regression-memory",
    createdAt,
  };

  regression.convertedRuleId = createdRule.id;
  regression.status = "resolved";
  regression.trust = {
    ...regression.trust,
    approvalState: "approved",
    lastChecked: createdAt,
  };
  regressionRuleFixtures.push(createdRule);

  return { createdRule };
};

const toRuleSeverity = (
  severity: RegressionSeverity,
): ConvertRegressionRuleSeverity => {
  if (severity === "critical") return "critical";
  if (severity === "high") return "do_not_break";
  return "important";
};
