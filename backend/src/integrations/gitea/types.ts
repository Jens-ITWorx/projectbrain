export type GiteaRepository = {
  id: number;
  name: string;
  full_name: string;
  description?: string;
  private: boolean;
  archived: boolean;
  default_branch: string;
  html_url: string;
  updated_at: string;
  permissions?: { admin?: boolean; push?: boolean; pull?: boolean };
  owner: { login: string };
};

export type CreateGiteaRepositoryInput = {
  name: string;
  description?: string;
  private: boolean;
  autoInit?: boolean;
  defaultBranch?: string;
};

export type GiteaContent = {
  type: "file" | "dir" | "symlink" | "submodule";
  name: string;
  path: string;
  sha: string;
  size: number;
  encoding?: string;
  content?: string;
  html_url?: string;
  download_url?: string;
};

export type GiteaTreeEntry = {
  path: string;
  mode?: string;
  type: "blob" | "tree" | "commit";
  size?: number;
  sha: string;
};

export type GiteaTree = {
  sha: string;
  tree: GiteaTreeEntry[];
  truncated?: boolean;
  page?: number;
  total_count?: number;
};

export type GiteaPullRequest = {
  id: number;
  number: number;
  title: string;
  state: string;
  html_url: string;
  merged: boolean;
  mergeable?: boolean;
  draft?: boolean;
  merged_at?: string;
  merge_commit_sha?: string;
  created_at: string;
  updated_at: string;
  head: { ref: string; sha: string; label?: string; repo?: { id: number } };
  base: { ref: string; sha: string; repo?: { id: number } };
};

export type GiteaBranch = {
  name: string;
  commit: { id: string; message?: string; timestamp?: string };
  protected: boolean;
};

export type GiteaBranchProtection = {
  branch_name?: string;
  enable_push?: boolean;
  enable_force_push?: boolean;
  enable_status_check?: boolean;
  status_check_contexts?: string[];
  enable_push_whitelist?: boolean;
  enable_force_push_allowlist?: boolean;
  enable_bypass_allowlist?: boolean;
  required_approvals?: number;
  block_on_rejected_reviews?: boolean;
  block_on_outdated_branch?: boolean;
};

export type GiteaPullRequestReview = {
  id: number;
  state: string;
  commit_id: string;
  submitted_at: string;
  user?: { login?: string } | null;
};

export type GiteaSearchResult = {
  name: string;
  path: string;
  sha: string;
  html_url?: string;
  repository?: { full_name?: string };
};

export type GiteaActionRun = {
  id: number;
  run_number: number;
  run_attempt?: number;
  display_title: string;
  path: string;
  event: string;
  head_sha: string;
  head_branch?: string;
  status: "pending" | "queued" | "in_progress" | "completed" | string;
  conclusion?: "success" | "failure" | "cancelled" | "skipped" | string;
  html_url: string;
  started_at?: string;
  completed_at?: string;
  pull_requests?: Array<{ number?: number; head?: { ref?: string; sha?: string }; base?: { ref?: string; sha?: string } }>;
  jobs?: GiteaActionJob[];
};

export type GiteaActionRunList = { total_count: number; workflow_runs: GiteaActionRun[] };

export type GiteaActionRunner = {
  id: number;
  name: string;
  status: string;
  busy: boolean;
  disabled: boolean;
  ephemeral: boolean;
  labels: Array<{ id: number; name: string; type: string }>;
};

export type GiteaActionRunnerList = { total_count: number; runners: GiteaActionRunner[] };

export type GiteaActionJobStep = {
  name: string;
  number: number;
  status: string;
  conclusion?: string;
  started_at?: string;
  completed_at?: string;
};

export type GiteaActionJob = {
  id: number;
  html_url: string;
  run_id: number;
  name: string;
  labels: string[];
  run_attempt: number;
  head_sha: string;
  head_branch?: string;
  status: string;
  conclusion?: string;
  runner_id: number;
  runner_name?: string;
  steps: GiteaActionJobStep[];
  created_at: string;
  started_at?: string;
  completed_at?: string;
};

export type GiteaActionJobList = { total_count: number; jobs: GiteaActionJob[] };
export type GiteaLabel = { id: number; name: string; color: string; description?: string; url?: string };
export type GiteaIssue = {
  id: number;
  number: number;
  title: string;
  body: string;
  state: "open" | "closed" | string;
  html_url: string;
  labels: GiteaLabel[];
  created_at: string;
  updated_at: string;
  closed_at?: string;
  user?: { login: string };
};
export type GiteaIssueComment = { id: number; body: string; html_url?: string; created_at: string; updated_at: string; user?: { login: string } };
export type GiteaWebhook = { id: number; type: string; active: boolean; events?: string[]; config: { url?: string; content_type?: string } };
