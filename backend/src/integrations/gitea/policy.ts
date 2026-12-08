import type { GiteaActionRun, GiteaPullRequest } from "./types.js";

export const findReusableDeliveryPullRequest = (pullRequests: GiteaPullRequest[], branch: string, base: string, headSha: string) => {
  const matches = pullRequests.filter((pr) => pr.head.ref === branch && pr.head.sha === headSha && pr.base.ref === base &&
    (pr.state === "open" || pr.merged));
  if (matches.length > 1) throw new Error("FEATURE_DELIVERY_PULL_REQUEST_AMBIGUOUS");
  const match = matches[0];
  if (match?.merged && !/^[0-9a-f]{40,64}$/i.test(match.merge_commit_sha ?? "")) throw new Error("FEATURE_DELIVERY_MERGE_EVIDENCE_REQUIRED");
  return match;
};

const forbiddenSegments = new Set([".git", ".ssh"]);
const sensitiveNames = /(^|\/)(\.env($|\.(?!example$|sample$))|id_(rsa|dsa|ecdsa|ed25519)|.*\.(pem|p12|pfx|key)|credentials(?:\.[^/]*)?|secrets?(?:\.[^/]*)?)$/i;

export const MAX_GITEA_FILE_BYTES = 512 * 1024;

export const normalizeRepositoryPath = (input: string): string => {
  const path = input.trim().replace(/\\/g, "/").replace(/^\/+/, "");
  const segments = path.split("/").filter(Boolean);
  if (!path || segments.some((segment) => segment === ".." || segment === "." || forbiddenSegments.has(segment.toLowerCase()))) {
    throw new Error("REPOSITORY_PATH_FORBIDDEN");
  }
  return segments.join("/");
};

export const assertReadablePath = (input: string): string => {
  const path = normalizeRepositoryPath(input);
  if (sensitiveNames.test(path)) throw new Error("SENSITIVE_PATH_FORBIDDEN");
  return path;
};

export const assertWritablePath = (input: string): string => assertReadablePath(input);

export const assertExpectedFileSha = (expectedSha: string | undefined, actualSha: string | undefined): void => {
  if (expectedSha !== actualSha) throw new Error("GITEA_FILE_CONFLICT");
};

const assertNonDefaultBranch = (branch: string, defaultBranch: string, errorCode: string): string => {
  const normalized = branch.trim();
  if (!/^[a-z0-9][a-z0-9._/-]{0,299}$/i.test(normalized) || normalized.includes("..") || normalized.includes("//") || normalized.endsWith("/") || normalized.endsWith(".lock")) {
    throw new Error(errorCode);
  }
  if (normalized === defaultBranch) throw new Error("DEFAULT_BRANCH_WRITE_FORBIDDEN");
  return normalized;
};

export const assertChatGptBranch = (branch: string, defaultBranch: string): string =>
  assertNonDefaultBranch(branch, defaultBranch, "MCP_BRANCH_FORBIDDEN");

export const assertProjectBrainBranch = (branch: string, defaultBranch: string): string =>
  assertNonDefaultBranch(branch, defaultBranch, "PROJECTBRAIN_BRANCH_FORBIDDEN");

export const assertFileSize = (content: string): void => {
  if (Buffer.byteLength(content, "utf8") > MAX_GITEA_FILE_BYTES) throw new Error("MCP_FILE_TOO_LARGE");
};

const actionWorkflowKey = (run: GiteaActionRun): string =>
  `${run.event}:${(typeof run.path === "string" ? run.path.split("@")[0]?.trim() : "") || (typeof run.display_title === "string" ? run.display_title.trim() : "") || `workflow-${run.id}`}`;

const managedValidationWorkflowPaths = new Set([
  "managed-validation.yml",
  ".gitea/workflows/managed-validation.yml",
]);

type ManagedWorkflowPath = { canonicalBase: boolean; valid: boolean; ref?: string };

const parseManagedValidationWorkflowPath = (path: unknown): ManagedWorkflowPath => {
  if (typeof path !== "string" || path.length === 0 || path.length > 512) return { canonicalBase: false, valid: false };
  const parts = path.split("@");
  if (!managedValidationWorkflowPaths.has(parts[0] ?? "")) return { canonicalBase: false, valid: false };
  if (parts.length === 1) return { canonicalBase: true, valid: true };
  if (parts.length !== 2) return { canonicalBase: true, valid: false };
  const ref = parts[1] ?? "";
  const pullRequestRef = /^refs\/pull\/([1-9]\d*)\/head$/.exec(ref);
  if (pullRequestRef && Number.isSafeInteger(Number(pullRequestRef[1]))) return { canonicalBase: true, valid: true, ref };
  if (/^refs\/heads\/[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(ref)
    && !ref.includes("..") && !ref.includes("//") && !ref.endsWith("/")) {
    return { canonicalBase: true, valid: true, ref };
  }
  return { canonicalBase: true, valid: false };
};

export const isManagedValidationWorkflowPath = (path: unknown): boolean => parseManagedValidationWorkflowPath(path).valid;

export const managedValidationWorkflowPullRequestNumber = (path: unknown): number | undefined => {
  const info = parseManagedValidationWorkflowPath(path);
  const match = info.valid && info.ref ? /^refs\/pull\/([1-9]\d*)\/head$/.exec(info.ref) : null;
  const number = match ? Number(match[1]) : undefined;
  return Number.isSafeInteger(number) ? number : undefined;
};

export const actionRunMatchesPullRequestNumber = (run: GiteaActionRun, expectedNumber: number): boolean => {
  if (!Number.isSafeInteger(expectedNumber) || expectedNumber < 1) return false;
  if (!run || typeof run !== "object" || !isManagedValidationWorkflowPath(run.path)) return false;
  const pathNumber = managedValidationWorkflowPullRequestNumber(run.path);
  if (pathNumber !== undefined && pathNumber !== expectedNumber) return false;
  const references = run.pull_requests ?? [];
  if (!Array.isArray(references)) return false;
  const explicitNumbers: number[] = [];
  for (const reference of references) {
    if (!reference || typeof reference !== "object") return false;
    if (reference.number !== undefined) explicitNumbers.push(reference.number);
  }
  if (explicitNumbers.some((number) => !Number.isSafeInteger(number) || number < 1 || number !== expectedNumber)) return false;
  return pathNumber === expectedNumber || explicitNumbers.includes(expectedNumber);
};

// Native Gitea PR runs may omit head_branch. Keep the immutable SHA as the
// primary identity, and reject contradictory PR metadata when it is supplied.
export const exactHeadActionRuns = (runs: GiteaActionRun[], branch: string, headSha: string): GiteaActionRun[] =>
  runs.filter((run) => {
    if (!run || typeof run !== "object" || run.head_sha !== headSha) return false;
    if (run.head_branch !== undefined && typeof run.head_branch !== "string") return false;
    if (run.event === "pull_request" && run.pull_requests !== undefined && !Array.isArray(run.pull_requests)) return false;
    const references = run.event === "pull_request" ? run.pull_requests ?? [] : [];
    if (references.some((pr) => {
      if (!pr || typeof pr !== "object") return true;
      if (pr.number !== undefined && (!Number.isSafeInteger(pr.number) || pr.number < 1)) return true;
      if (pr.head !== undefined && (!pr.head || typeof pr.head !== "object")) return true;
      if (pr.head?.ref !== undefined && (typeof pr.head.ref !== "string" || pr.head.ref !== branch)) return true;
      if (pr.head?.sha !== undefined && (typeof pr.head.sha !== "string" || pr.head.sha !== headSha)) return true;
      return false;
    })) return false;
    if (run.head_branch === branch) return true;
    if (run.head_branch?.trim() || run.event !== "pull_request") return false;
    return references.length === 0 || references.every((pr) =>
      (!pr.head?.ref || pr.head.ref === branch) && (!pr.head?.sha || pr.head.sha === headSha));
  });

const isManagedFullValidationRun = (run: GiteaActionRun): boolean => {
  if (run.event !== "workflow_dispatch" && run.event !== "pull_request") return false;
  const path = parseManagedValidationWorkflowPath(run.path);
  if (!path.valid) return false;
  if (run.event === "pull_request") return !path.ref || path.ref.startsWith("refs/pull/");
  return !path.ref || path.ref.startsWith("refs/heads/");
};

const hasSuccessfulFullJob = (run: GiteaActionRun, branch: string): boolean => {
  if (!Array.isArray(run.jobs)) return false;
  const fullJobs = run.jobs.filter((job) => typeof job?.name === "string" && job.name.trim().toLowerCase() === "full");
  if (fullJobs.length !== 1) return false;
  const [job] = fullJobs;
  if (!job || job.status !== "completed" || job.conclusion !== "success") return false;
  if (!Number.isSafeInteger(job.id) || job.id < 1 || job.run_id !== run.id) return false;
  if (!Number.isSafeInteger(run.run_attempt) || run.run_attempt! < 1 || job.run_attempt !== run.run_attempt) return false;
  if (typeof job.head_sha !== "string" || job.head_sha !== run.head_sha) return false;
  if (job.head_branch?.trim() && job.head_branch !== branch) return false;
  return true;
};

const hasValidRunOrdering = (run: GiteaActionRun): boolean =>
  Number.isSafeInteger(run.id) && run.id > 0
  && Number.isSafeInteger(run.run_number) && run.run_number > 0
  && (run.run_attempt === undefined || (Number.isSafeInteger(run.run_attempt) && run.run_attempt >= 1));

const compareRunFreshness = (left: GiteaActionRun, right: GiteaActionRun): number =>
  (right.run_number - left.run_number)
  || ((right.run_attempt ?? 0) - (left.run_attempt ?? 0))
  || (right.id - left.id);

const latestManagedFullRun = (runs: GiteaActionRun[], branch: string, headSha: string, expectedPullRequestNumber?: number): GiteaActionRun | undefined => {
  const fullRuns = exactHeadActionRuns(runs, branch, headSha)
    .filter(isManagedFullValidationRun)
    .filter((run) => expectedPullRequestNumber === undefined || actionRunMatchesPullRequestNumber(run, expectedPullRequestNumber));
  if (fullRuns.some((run) => !hasValidRunOrdering(run))) throw new Error("FEATURE_DELIVERY_FULL_VALIDATION_REQUIRED");
  return fullRuns.sort(compareRunFreshness)[0];
};

export const successfulFullActionRun = (runs: GiteaActionRun[], branch: string, headSha: string, expectedPullRequestNumber?: number): GiteaActionRun => {
  const latest = latestManagedFullRun(runs, branch, headSha, expectedPullRequestNumber);
  if (!latest || latest.status !== "completed" || latest.conclusion !== "success" || !hasSuccessfulFullJob(latest, branch)) {
    throw new Error("FEATURE_DELIVERY_FULL_VALIDATION_REQUIRED");
  }
  return latest;
};

export const assertSuccessfulPullRequestFullActionRun = (runs: GiteaActionRun[], branch: string, headSha: string, expectedPullRequestNumber?: number): GiteaActionRun => {
  const latest = latestManagedFullRun(runs.filter((run) => run.event === "pull_request"), branch, headSha, expectedPullRequestNumber);
  if (!latest || latest.status !== "completed" || latest.conclusion !== "success" || !hasSuccessfulFullJob(latest, branch)) {
    throw new Error("FEATURE_DELIVERY_PULL_REQUEST_FULL_VALIDATION_REQUIRED");
  }
  assertSuccessfulActionRuns(runs, branch, headSha, expectedPullRequestNumber);
  return latest;
};

export const assertSuccessfulActionRuns = (runs: GiteaActionRun[], branch: string, headSha: string, expectedPullRequestNumber?: number): GiteaActionRun[] => {
  const candidates = exactHeadActionRuns(runs, branch, headSha);
  if (candidates.some((run) => typeof run.path !== "string" || run.path.length === 0)) throw new Error("FEATURE_DELIVERY_CI_NOT_SUCCESSFUL");
  const exactRuns = candidates;
  if (exactRuns.length === 0) throw new Error("FEATURE_DELIVERY_CI_NOT_SUCCESSFUL");
  successfulFullActionRun(exactRuns, branch, headSha, expectedPullRequestNumber);

  // Gitea retains failed attempts when the same workflow is rerun for an
  // unchanged revision. Authorization therefore follows the newest run of each
  // workflow, while callers still receive the complete exact-SHA evidence set.
  const latestByWorkflow = new Map<string, GiteaActionRun>();
  for (const run of exactRuns) {
    const key = actionWorkflowKey(run);
    const current = latestByWorkflow.get(key);
    if (!hasValidRunOrdering(run)) throw new Error("FEATURE_DELIVERY_CI_NOT_SUCCESSFUL");
    if (!current || compareRunFreshness(current, run) > 0) {
      latestByWorkflow.set(key, run);
    }
  }

  if ([...latestByWorkflow.values()].some((run) => run.status !== "completed" || run.conclusion !== "success")) {
    throw new Error("FEATURE_DELIVERY_CI_NOT_SUCCESSFUL");
  }
  return exactRuns;
};
