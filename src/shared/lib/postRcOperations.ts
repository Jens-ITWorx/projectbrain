export type PostRcCheck = {
  id: string;
  label: string;
  cadence: "after deploy" | "daily" | "before changes" | "incident";
  command: string;
  expectedSignal: string;
};

export type RollbackStep = {
  id: string;
  label: string;
  purpose: string;
  command: string;
  expectedSignal: string;
};

export const postRcChecks: PostRcCheck[] = [
  {
    id: "deployment-receipt",
    label: "Deployment receipt",
    cadence: "after deploy",
    command: "Review the latest jens/projectbrain Deployment Controller receipt for the intended protected-main SHA.",
    expectedSignal: "The exact SHA reports state deployed, receiptStatus verified and validation result pass.",
  },
  {
    id: "backend-readiness",
    label: "Backend readiness",
    cadence: "daily",
    command: "Refresh ProjectBrain Systeemstatus and inspect API/database readiness.",
    expectedSignal: "Readiness is ready, database-backed and reports the expected migration state.",
  },
  {
    id: "portfolio-truth",
    label: "Portfolio truth",
    cadence: "daily",
    command: "Open Portfolio and verify attention, active work, recovery and recent delivery signals.",
    expectedSignal: "No stale or contradictory project state is presented as current truth.",
  },
  {
    id: "recovery-evidence",
    label: "Recovery evidence",
    cadence: "before changes",
    command: "Review the current recovery runbook and required backup/restore evidence before a risky change.",
    expectedSignal: "Required recovery evidence is current before a high-risk production change proceeds.",
  },
  {
    id: "runtime-browser",
    label: "Runtime browser check",
    cadence: "after deploy",
    command: "Exercise one representative authenticated project flow affected by the release.",
    expectedSignal: "The flow completes without console errors, contradictory state or false completion.",
  },
  {
    id: "diagnostics-triage",
    label: "Diagnostics triage",
    cadence: "incident",
    command: "Use ProjectBrain diagnostics and bounded server/controller evidence before considering recovery mutation.",
    expectedSignal: "The failing layer and current revision are identified before rollback or repair is attempted.",
  },
];

export const rollbackSteps: RollbackStep[] = [
  {
    id: "capture-current",
    label: "1. Capture current evidence",
    purpose: "Preserve the current failing revision, controller receipt and runtime diagnosis before rollback.",
    command: "Record the latest verified ProjectBrain receipt, readiness state, diagnostics and incident evidence.",
    expectedSignal: "The current exact SHA and failure evidence are preserved without mutating production.",
  },
  {
    id: "select-verified-revision",
    label: "2. Select a verified rollback revision",
    purpose: "Rollback only to a revision with trustworthy prior delivery and runtime evidence.",
    command: "Choose a prior ProjectBrain revision from verified Deployment Controller receipts and confirm its recovery compatibility.",
    expectedSignal: "The rollback target is immutable, previously verified and compatible with current persistent data expectations.",
  },
  {
    id: "confirm-recovery-boundary",
    label: "3. Confirm recovery boundary",
    purpose: "Protect persistent data and satisfy any required backup/restore gate before rollback.",
    command: "Follow the current recovery runbook and capture required backup/restore evidence before rollback mutation.",
    expectedSignal: "Recovery prerequisites are satisfied and live data is protected.",
  },
  {
    id: "controller-rollback",
    label: "4. Execute governed rollback",
    purpose: "Keep rollback ownership in the root-owned production controller instead of CI or a Tower shell.",
    command: "Use the registered ProjectBrain rollback path in the root-owned Deployment Controller for the selected verified revision.",
    expectedSignal: "The controller completes rollback through its governed target and records a new immutable result.",
  },
  {
    id: "verify-rollback",
    label: "5. Verify rollback receipt and runtime",
    purpose: "Prove both revision identity and application health after rollback.",
    command: "Verify the rollback controller receipt first, then refresh Systeemstatus and run representative authenticated smoke.",
    expectedSignal: "The intended rollback SHA is verified as deployed and runtime readiness is healthy.",
  },
  {
    id: "fix-forward",
    label: "6. Return through protected main",
    purpose: "Restore forward progress without manually moving Tower source or bypassing validation.",
    command: "Deliver the incident fix through a reviewed PR to protected main and let runnerless delivery promote the validated merged SHA.",
    expectedSignal: "A new verified controller receipt proves the fixed protected-main revision is deployed.",
  },
];
