export type AutonomyExecutionTarget = {
  surface: "gitea";
  claimMode: "branch";
  completionMode: "validated_merge";
  repositoryLinkId: string;
  owner: string;
  repository: string;
  fullName: string;
  defaultBranch: string;
  branch: string;
};

export const hasGiteaAutonomyCompletionEvidence = (evidence: string[] | undefined) => {
  const values = evidence ?? [];
  return values.some((entry) => entry.startsWith("gitea:auto:merge:"))
    && values.some((entry) => entry.startsWith("gitea:auto:head:"))
    && values.some((entry) => entry.startsWith("gitea:auto:validation:"));
};
