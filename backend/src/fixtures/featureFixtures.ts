import type {
  EvidenceDto,
  FeatureDto,
  FeatureGroupDto,
  PaginatedListResponse,
} from "../types/api.js";

export type PaginationInput = {
  page: number;
  pageSize: number;
  cursor?: string;
  sort?: string;
  filters?: Record<string, string | number | boolean | string[]>;
};

export const featureGroupFixtures: FeatureGroupDto[] = [
  {
    id: "auth",
    projectId: "widefrog",
    name: "Authentication",
    description: "Authentication and identity layer",
    focusArea: "architecture",
    featureIds: ["f-auth-social", "f-auth-mfa"],
  },
  {
    id: "onboarding",
    projectId: "nebula",
    name: "Onboarding",
    description: "Identity and team onboarding modules",
    focusArea: "delivery",
    featureIds: ["f-onboard-flow"],
  },
];

export const featureFixtures: FeatureDto[] = [
  {
    id: "f-auth-social",
    projectId: "widefrog",
    groupId: "auth",
    name: "Social Login",
    description:
      "OAuth2 login via Google and GitHub with account linking and fallback recovery.",
    status: "Done",
    confidence: 97,
    health: 95,
    bugCount: 0,
    taskCount: 0,
    decisionCount: 0,
    codeEvidence: [
      {
        file: "src/services/auth.service.ts",
        lines: "120-245",
        type: "Logic",
        link: "file://src/services/auth.service.ts",
      },
      {
        file: "src/components/LoginForm.tsx",
        lines: "45-82",
        type: "UI",
        link: "file://src/components/LoginForm.tsx",
      },
    ],
    aiSuggestionCount: 0,
    evidenceIds: ["ev-wide-03"],
  },
  {
    id: "f-auth-mfa",
    projectId: "widefrog",
    groupId: "auth",
    name: "Multi-factor Authentication",
    description:
      "SMS and TOTP based second factor, enforced for privileged actions.",
    status: "In Progress",
    lifecycle: "active",
    intent: "Protect privileged actions without increasing account recovery risk.",
    initiativeId: "init-wide-reliability",
    evidenceStrength: "medium",
    confidence: 88,
    health: 80,
    bugCount: 1,
    taskCount: 1,
    decisionCount: 1,
    codeEvidence: [
      {
        file: "src/hooks/useMFA.ts",
        lines: "10-78",
        type: "Hook",
        link: "file://src/hooks/useMFA.ts",
      },
    ],
    aiSuggestionCount: 1,
    evidenceIds: ["ev-wide-01", "ev-wide-02", "ev-wide-03", "ev-wide-04"],
  },
  {
    id: "f-onboard-flow",
    projectId: "nebula",
    groupId: "onboarding",
    name: "Team Onboarding Flow",
    description: "Wizard with role-based defaults and policy checks.",
    status: "Todo",
    confidence: 72,
    health: 70,
    bugCount: 0,
    taskCount: 0,
    decisionCount: 0,
    codeEvidence: [],
    aiSuggestionCount: 0,
    evidenceIds: ["ev-nebula-01"],
  },
];

export const evidenceFixtures: EvidenceDto[] = [
  {
    id: "ev-wide-01",
    projectId: "widefrog",
    type: "analysis",
    linkedEntity: {
      type: "feature",
      id: "f-auth-mfa",
      label: "Multi-factor Authentication",
    },
    featureIds: ["f-auth-mfa"],
    source: "architecture-first import pipeline",
    confidence: 94,
    reason:
      "Feature flagged for telemetry verification due missing queue coverage.",
    lastSeen: "2026-06-03T09:20:00Z",
    approvalState: "approved",
    route: "/projects/widefrog/features/f-auth-mfa",
  },
  {
    id: "ev-wide-02",
    projectId: "widefrog",
    type: "check",
    linkedEntity: {
      type: "check",
      id: "ck-wide-01",
      label: "Authentication evidence check",
    },
    featureIds: ["f-auth-mfa"],
    source: "mock check engine",
    confidence: 88,
    reason: "Evidence missing for queue telemetry in streaming contexts.",
    lastSeen: "2026-06-03T09:40:00Z",
    approvalState: "pending",
    route: "/projects/widefrog/checks",
  },
  {
    id: "ev-wide-03",
    projectId: "widefrog",
    type: "relationship",
    linkedEntity: {
      type: "feature",
      id: "f-auth-social",
      label: "Social Login",
    },
    featureIds: ["f-auth-social", "f-auth-mfa"],
    source: "review-board",
    confidence: 86,
    reason:
      "Dependency edge indicates fallback flow should stay aligned with MFA.",
    lastSeen: "2026-06-03T10:00:00Z",
    approvalState: "approved",
    route: "/projects/widefrog/relationships",
  },
  {
    id: "ev-wide-04",
    projectId: "widefrog",
    type: "memory-rule",
    linkedEntity: {
      type: "memory-rule",
      id: "R-SEC-02",
      label: "Global API Error Handling",
    },
    featureIds: ["f-auth-mfa"],
    source: "manual review",
    confidence: 97,
    reason:
      "Memory rule linked to all API-related checks and evidence generation.",
    lastSeen: "2026-06-03T12:20:00Z",
    approvalState: "approved",
    route: "/projects/widefrog/memory",
  },
  {
    id: "ev-wide-05",
    projectId: "widefrog",
    type: "architecture",
    linkedEntity: {
      type: "architecture",
      id: "arch-widefrog-v1",
      label: "Frontend architecture map",
    },
    featureIds: [],
    source: "import scan",
    confidence: 91,
    reason: "Stack and layers inferred before feature checks.",
    lastSeen: "2026-06-03T09:00:00Z",
    approvalState: "approved",
    route: "/projects/widefrog/checks?section=pipeline",
  },
  {
    id: "ev-nebula-01",
    projectId: "nebula",
    type: "artifact",
    linkedEntity: {
      type: "feature",
      id: "f-onboard-flow",
      label: "Team Onboarding Flow",
    },
    featureIds: ["f-onboard-flow"],
    source: "feature evidence placeholder",
    confidence: 72,
    reason: "Fixture evidence for onboarding policy baseline.",
    lastSeen: "2026-06-03T16:00:00Z",
    approvalState: "pending",
    route: "/projects/nebula/features/f-onboard-flow",
  },
];

export const listFeatureGroupsForProject = (
  projectId: string,
): FeatureGroupDto[] =>
  featureGroupFixtures.filter((group) => group.projectId === projectId);

export const listFeaturesForProject = (projectId: string): FeatureDto[] =>
  featureFixtures.filter((feature) => feature.projectId === projectId);

export const findFeature = (
  projectId: string,
  featureId: string,
): FeatureDto | undefined =>
  featureFixtures.find(
    (feature) => feature.projectId === projectId && feature.id === featureId,
  );

export const listEvidenceForProject = (projectId: string): EvidenceDto[] =>
  evidenceFixtures.filter((evidence) => evidence.projectId === projectId);

export const findEvidence = (
  projectId: string,
  evidenceId: string,
): EvidenceDto | undefined =>
  evidenceFixtures.find(
    (evidence) => evidence.projectId === projectId && evidence.id === evidenceId,
  );

export const listEvidenceForFeature = (
  projectId: string,
  featureId: string,
): EvidenceDto[] =>
  evidenceFixtures.filter(
    (evidence) =>
      evidence.projectId === projectId && evidence.featureIds.includes(featureId),
  );

export const paginate = <T>(
  items: T[],
  input: PaginationInput,
): PaginatedListResponse<T> => {
  const cursorOffset = input.cursor ? Number.parseInt(input.cursor, 10) : NaN;
  const start = Number.isFinite(cursorOffset)
    ? cursorOffset
    : (input.page - 1) * input.pageSize;
  const pageItems = items.slice(start, start + input.pageSize);
  const nextOffset = start + input.pageSize;

  return {
    items: pageItems,
    total: items.length,
    page: input.page,
    pageSize: input.pageSize,
    hasNextPage: nextOffset < items.length,
    hasPreviousPage: input.page > 1,
    ...(nextOffset < items.length ? { nextCursor: String(nextOffset) } : {}),
    ...(input.sort ? { sort: input.sort } : {}),
    ...(input.filters ? { filters: input.filters } : {}),
  };
};
