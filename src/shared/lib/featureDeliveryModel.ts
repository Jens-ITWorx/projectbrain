import type { ID } from "./model";

export interface FeatureDeliverySpec {
  version: number;
  problem: string;
  desiredOutcome: string;
  users: string[];
  goals: string[];
  nonGoals: string[];
  acceptanceCriteria: string[];
  implementationPlan: string[];
  risks: string[];
  validationCommands: string[];
  status: "draft" | "awaiting_approval" | "approved" | "executing" | "validating" | "pull_request_open" | "merged" | "verified" | "released" | "blocked" | "failed" | "cancelled" | "superseded";
  branch?: string;
  repositoryId?: string;
  changedFiles: string[];
  progressNotes: string[];
  reviewFeedback?: string;
  validationResults: Array<{ command: string; status: "passed" | "failed" | "not_run"; summary?: string }>;
  validationEvidence?: { provider: "gitea_actions"; runId: number; runNumber: number; url: string; workflowPath: string; headSha: string; conclusion: "success"; verifiedAt: string };
  pullRequest?: { number: number; url: string; title: string; state: string; mergedAt?: string; mergeCommitSha?: string };
  updatedBy: string;
  updatedAt: string;
}

export interface FeatureDelivery {
  id: ID;
  projectId: ID;
  title: string;
  intent: string;
  priority: "critical" | "important" | "normal" | "low";
  approvalState: string;
  spec: FeatureDeliverySpec;
  createdAt: string;
  updatedAt: string;
}
