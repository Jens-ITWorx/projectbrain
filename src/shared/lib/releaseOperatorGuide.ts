export type OperatorGuideStep = {
  id: string;
  label: string;
  purpose: string;
  command: string;
  expectedSignal: string;
};

export type OperatorGuideLink = {
  label: string;
  route: string;
  purpose: string;
};

export const operatorReleaseSteps: OperatorGuideStep[] = [
  {
    id: "exact-head-validation",
    label: "1. Validate the exact change head",
    purpose: "Prove the reviewed source revision before it is eligible for protected-main integration.",
    command: "Run managed exact-head validation and any targeted PostgreSQL/real-browser profile required by the changed contract.",
    expectedSignal: "Every required gate is successful on the exact reviewed head SHA.",
  },
  {
    id: "protected-main-merge",
    label: "2. Merge through protected main",
    purpose: "Integrate only the reviewed and validated head without bypassing branch protection.",
    command: "Review the pull request and merge the SHA-locked validated head into protected main.",
    expectedSignal: "Protected main advances through a reviewed merge and exposes one exact merged SHA.",
  },
  {
    id: "post-merge-validation",
    label: "3. Verify the merged SHA",
    purpose: "Bind post-merge evidence to the immutable revision that production delivery will consume.",
    command: "Require Managed validation / full (push), plus Main integration / integration (push) when runtime or persistence changed, on the exact merged SHA.",
    expectedSignal: "Required push contexts are successful for the same merged SHA.",
  },
  {
    id: "runnerless-delivery",
    label: "4. Verify runnerless delivery",
    purpose: "Let the root-owned Deployment Controller own production mutation and prove revision equivalence.",
    command: "Read the bounded ProjectBrain Deployment Controller receipt for the merged SHA; do not deploy from a CI runner or Tower shell.",
    expectedSignal: "The jens/projectbrain receipt reports the exact SHA with state deployed, receiptStatus verified and validation result pass.",
  },
  {
    id: "runtime-smoke",
    label: "5. Verify runtime separately",
    purpose: "Confirm the deployed application is usable without confusing health with source identity.",
    command: "Refresh Systeemstatus and exercise one representative authenticated product flow for the changed surface.",
    expectedSignal: "Runtime is healthy/ready and the representative flow has no contradictory state or user-facing failure.",
  },
  {
    id: "recovery-evidence",
    label: "6. Confirm recovery evidence when required",
    purpose: "Keep backup and restore proof aligned with the release policy without mutating production merely for cosmetic evidence.",
    command: "Follow the current recovery runbook when the release gate requires fresh backup or isolated restore evidence.",
    expectedSignal: "Required recovery evidence exists and the live data boundary remains protected.",
  },
  {
    id: "formal-publication",
    label: "7. Publish a tag or release only when required",
    purpose: "Keep release administration separate from implementation and deployment truth.",
    command: "Create the approved tag or Gitea Release only after exact-SHA validation, verified controller receipt and runtime smoke are complete.",
    expectedSignal: "Any published release points at an already verified revision and does not substitute for deployment evidence.",
  },
];

export const operatorGuideLinks: OperatorGuideLink[] = [
  {
    label: "Portfolio",
    route: "/portfolio",
    purpose: "Confirm current portfolio attention, running work and recent results.",
  },
  {
    label: "Projects",
    route: "/projects",
    purpose: "Open the relevant project and verify its current state and next action.",
  },
  {
    label: "Platform",
    route: "/platform",
    purpose: "Inspect technical runner, repository and diagnostic detail through progressive disclosure.",
  },
];
