import type {
  InsightListFilters,
  InsightReviewAction,
  ProjectInsightDto,
  TrustMetadataDto,
} from "../types/api.js";

const trustNow = "2026-06-04T09:00:00Z";

const trust = (source: string, confidence: number): TrustMetadataDto => ({
  source,
  confidence,
  evidence: [],
  lastChecked: trustNow,
  approvalState: "pending",
});

export const insightFixtures: ProjectInsightDto[] = [
  {
    id: "ins-wide-01",
    projectId: "widefrog",
    title: "Auth evidence confidence is strong but stale",
    category: "evidence",
    severity: "warning",
    status: "open",
    summary:
      "Authentication features have good evidence coverage, but the last confidence check predates the newest build.",
    recommendation:
      "Refresh feature evidence before using the auth context pack for implementation work.",
    reviewed: false,
    confidence: 86,
    linkedFeatureIds: ["f-auth-mfa", "f-auth-social"],
    linkedEvidenceIds: ["ev-auth-mfa-01"],
    trust: trust("deterministic insight fixture", 86),
    createdAt: "2026-06-04T09:15:00Z",
  },
  {
    id: "ins-wide-02",
    projectId: "widefrog",
    title: "Memory rules should be included in prompt context",
    category: "memory",
    severity: "high",
    status: "open",
    summary:
      "Do-not-break style memory rules are available but must be explicitly carried into generated context packs.",
    recommendation:
      "Include R-UX-01 and R-SEC-02 before generating developer prompts.",
    reviewed: false,
    confidence: 91,
    linkedFeatureIds: ["f-auth-mfa"],
    linkedEvidenceIds: [],
    trust: trust("deterministic insight fixture", 91),
    createdAt: "2026-06-04T10:20:00Z",
  },
];

export const listInsightsForProject = (projectId: string): ProjectInsightDto[] =>
  insightFixtures.filter((insight) => insight.projectId === projectId);

export const findInsight = (
  projectId: string,
  insightId: string,
): ProjectInsightDto | undefined =>
  insightFixtures.find(
    (insight) => insight.projectId === projectId && insight.id === insightId,
  );

export const applyInsightFilters = (
  insights: ProjectInsightDto[],
  filters: InsightListFilters,
): ProjectInsightDto[] =>
  insights.filter((insight) => {
    if (filters.category?.length && !filters.category.includes(insight.category)) {
      return false;
    }
    if (filters.severity?.length && !filters.severity.includes(insight.severity)) {
      return false;
    }
    if (filters.status?.length && !filters.status.includes(insight.status)) {
      return false;
    }
    if (filters.confidence !== undefined && insight.confidence !== filters.confidence) {
      return false;
    }
    if (filters.reviewed !== undefined && insight.reviewed !== filters.reviewed) {
      return false;
    }

    return true;
  });

export const reviewInsight = (
  projectId: string,
  insightId: string,
  action: InsightReviewAction,
  reason?: string,
): ProjectInsightDto | undefined => {
  const insight = findInsight(projectId, insightId);
  if (!insight) return undefined;

  const reviewedAt = new Date().toISOString();
  insight.status =
    action === "accept" ? "accepted" : action === "reject" ? "rejected" : "ignored";
  insight.reviewed = true;
  insight.reviewedAt = reviewedAt;
  insight.reviewReason = reason;
  insight.trust = {
    ...insight.trust,
    approvalState: action === "accept" ? "approved" : "rejected",
    lastChecked: reviewedAt,
  };

  return insight;
};
