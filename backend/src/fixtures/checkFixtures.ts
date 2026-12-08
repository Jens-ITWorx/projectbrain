import type {
  ApprovalState,
  CheckCategory,
  CheckItemDto,
  CheckListFilters,
  CheckPipelineStage,
  CheckSeverity,
  CheckStatus,
  ConvertTarget,
  ReviewAction,
  ReviewBoardDto,
  ReviewMutationResponseDto,
  TrustMetadataDto,
} from "../types/api.js";

const trustNow = "2026-06-04T09:00:00Z";

const trust = (
  confidence: number,
  approvalState: ApprovalState = "pending",
): TrustMetadataDto => ({
  source: "deterministic check fixture",
  confidence,
  evidence: [
    {
      id: "e-arch-01",
      type: "analysis",
      refId: "arch-widefrog-v1",
      label: "architecture model baseline",
    },
  ],
  lastChecked: trustNow,
  approvalState,
});

let conversionCounter = 1;

export const checkFixtures: CheckItemDto[] = [
  {
    id: "ck-wide-01",
    projectId: "widefrog",
    title: "Authentication evidence check",
    severity: "warning",
    status: "open",
    pipelineStage: "risk_analysis",
    category: "missing evidence",
    architectureModelId: "arch-widefrog-v1",
    linkedFeatureIds: ["f-auth-mfa", "f-auth-social"],
    linkedEvidenceIds: ["ev-wide-01", "ev-wide-02"],
    linkedRelationshipIds: ["rel-01"],
    linkedContextPackIds: ["cp-widefrog-core"],
    linkedEntities: [
      {
        type: "check",
        id: "ck-wide-01",
        label: "Authentication evidence check",
        link: "/projects/widefrog/checks?section=review",
      },
      {
        type: "feature",
        id: "f-auth-mfa",
        label: "Multi-factor Authentication",
        link: "/projects/widefrog/features/f-auth-mfa",
      },
      {
        type: "feature",
        id: "f-auth-social",
        label: "Social Login",
        link: "/projects/widefrog/features/f-auth-social",
      },
    ],
    detail:
      "Two checks are incomplete due missing queue telemetry in streaming states.",
    trust: trust(94),
  },
  {
    id: "ck-wide-02",
    projectId: "widefrog",
    title: "MFA implementation confirmed",
    severity: "info",
    status: "resolved",
    pipelineStage: "feature_detection",
    category: "confirmed feature",
    linkedFeatureIds: ["f-auth-mfa"],
    linkedEvidenceIds: ["ev-wide-01"],
    linkedContextPackIds: ["cp-widefrog-core"],
    detail: "MFA exists in the feature map and has linked implementation evidence.",
    trust: trust(91, "approved"),
  },
  {
    id: "ck-wide-03",
    projectId: "widefrog",
    title: "Streaming queue regression candidate",
    severity: "high",
    status: "open",
    pipelineStage: "risk_analysis",
    category: "possible regression",
    linkedFeatureIds: ["f-auth-mfa"],
    linkedEvidenceIds: ["ev-wide-02"],
    linkedContextPackIds: ["cp-widefrog-core"],
    detail:
      "Queue telemetry may regress under low-bandwidth Safari conditions.",
    trust: trust(87),
  },
  {
    id: "ck-wide-04",
    projectId: "widefrog",
    title: "Relationship graph duplicate risk",
    severity: "warning",
    status: "in_progress",
    pipelineStage: "recommendation",
    category: "architecture conflict",
    linkedFeatureIds: ["f-auth-mfa", "f-auth-social"],
    linkedRelationshipIds: ["rel-01"],
    linkedContextPackIds: ["cp-widefrog-core"],
    detail: "Auth fallback and MFA relationship semantics need review.",
    trust: trust(79),
  },
  {
    id: "ck-wide-05",
    projectId: "widefrog",
    title: "Recovery codes candidate",
    severity: "info",
    status: "open",
    pipelineStage: "feature_detection",
    category: "new feature candidate",
    linkedFeatureIds: ["f-auth-mfa"],
    linkedContextPackIds: ["cp-widefrog-core"],
    detail: "Backup recovery codes are suggested for privileged action recovery.",
    trust: trust(76),
  },
  {
    id: "ck-wide-06",
    projectId: "widefrog",
    title: "Unclear Codex import review mapping",
    severity: "warning",
    status: "open",
    pipelineStage: "module_inference",
    category: "uncertain finding",
    linkedContextPackIds: ["cp-widefrog-core"],
    detail: "Codex output import review state needs a stronger mapping.",
    trust: trust(68),
  },
  {
    id: "ck-wide-07",
    projectId: "widefrog",
    title: "Missing prompt verification",
    severity: "critical",
    status: "open",
    pipelineStage: "recommendation",
    category: "missing verification",
    linkedContextPackIds: ["cp-widefrog-core"],
    detail: "Prompt generation needs explicit validation before backend switch.",
    trust: trust(83),
  },
  {
    id: "ck-nebula-01",
    projectId: "nebula",
    title: "Onboarding policy evidence placeholder",
    severity: "warning",
    status: "open",
    pipelineStage: "risk_analysis",
    category: "missing evidence",
    linkedFeatureIds: ["f-onboard-flow"],
    linkedContextPackIds: ["cp-nebula-core"],
    detail: "Onboarding policy needs verified evidence before implementation.",
    trust: trust(72),
  },
];

export const listChecksForProject = (projectId: string): CheckItemDto[] =>
  checkFixtures.filter((check) => check.projectId === projectId);

export const findCheck = (
  projectId: string,
  checkId: string,
): CheckItemDto | undefined =>
  checkFixtures.find((check) => check.projectId === projectId && check.id === checkId);

export const applyCheckFilters = (
  checks: CheckItemDto[],
  filters: CheckListFilters,
): CheckItemDto[] =>
  checks.filter((check) => {
    if (filters.status?.length && !filters.status.includes(check.status)) {
      return false;
    }
    if (filters.severity?.length && !filters.severity.includes(check.severity)) {
      return false;
    }
    if (filters.source?.length && !filters.source.includes(check.pipelineStage)) {
      return false;
    }
    if (filters.category?.length && !filters.category.includes(check.category)) {
      return false;
    }
    if (
      filters.confidence !== undefined &&
      check.trust.confidence !== filters.confidence
    ) {
      return false;
    }
    if (
      filters.approvalState !== undefined &&
      check.trust.approvalState !== filters.approvalState
    ) {
      return false;
    }

    return true;
  });

export const toReviewBoard = (checks: CheckItemDto[]): ReviewBoardDto => ({
  confirmedFeatures: checks.filter(
    (check) => check.category === "confirmed feature",
  ),
  newFeatureCandidates: checks.filter(
    (check) => check.category === "new feature candidate",
  ),
  possibleRegressions: checks.filter(
    (check) => check.category === "possible regression",
  ),
  uncertainFindings: checks.filter(
    (check) => check.category === "uncertain finding",
  ),
  missingEvidence: checks.filter((check) => check.category === "missing evidence"),
  missingVerification: checks.filter(
    (check) => check.category === "missing verification",
  ),
  architectureConflicts: checks.filter(
    (check) => check.category === "architecture conflict",
  ),
});

export const applyReviewAction = (
  projectId: string,
  sourceId: string,
  action: ReviewAction,
  reason?: string,
  targetEntityId?: string,
): ReviewMutationResponseDto | undefined => {
  const check = findCheck(projectId, sourceId);
  if (!check) return undefined;

  check.status = "resolved";
  check.reviewAction = action;
  check.reviewReason = reason;
  check.reviewedAt = new Date().toISOString();
  check.trust = {
    ...check.trust,
    approvalState: action === "reject" || action === "ignore" ? "rejected" : "approved",
    lastChecked: check.reviewedAt,
  };

  if (action === "merge") {
    check.mergedIntoEntityId = targetEntityId;
  }

  return {
    success: true,
    message: `Check ${sourceId} review action ${action} applied.`,
    updatedEntityId: sourceId,
    affectedEntities: targetEntityId ? [sourceId, targetEntityId] : [sourceId],
  };
};

export const convertCheck = (
  projectId: string,
  sourceId: string,
  target: ConvertTarget,
  title?: string,
  reason?: string,
): ReviewMutationResponseDto | undefined => {
  const check = findCheck(projectId, sourceId);
  if (!check) return undefined;

  const createdEntityId = `mock-${target.replace("_", "-")}-${conversionCounter++}`;
  const convertedAt = new Date().toISOString();
  check.status = "resolved";
  check.convertedTarget = target;
  check.convertedEntityId = createdEntityId;
  check.reviewReason = reason;
  check.reviewedAt = convertedAt;
  check.trust = {
    ...check.trust,
    approvalState: "approved",
    lastChecked: convertedAt,
  };

  const titleSuffix = title?.trim() ? ` with title '${title.trim()}'` : "";

  return {
    success: true,
    message: `Converted check ${sourceId} to ${target} ${createdEntityId}${titleSuffix}.`,
    updatedEntityId: sourceId,
    createdEntityId,
    affectedEntities: [sourceId, createdEntityId],
  };
};

export const checkFilterValues = {
  status: ["open", "in_progress", "resolved"] satisfies CheckStatus[],
  severity: ["info", "warning", "high", "critical"] satisfies CheckSeverity[],
  source: [
    "ingest",
    "architecture_discovery",
    "module_inference",
    "feature_detection",
    "risk_analysis",
    "recommendation",
  ] satisfies CheckPipelineStage[],
  category: [
    "confirmed feature",
    "new feature candidate",
    "possible regression",
    "uncertain finding",
    "missing evidence",
    "missing verification",
    "architecture conflict",
  ] satisfies CheckCategory[],
};
