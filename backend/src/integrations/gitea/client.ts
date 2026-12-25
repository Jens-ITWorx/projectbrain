import type { CreateGiteaRepositoryInput, GiteaActionJobList, GiteaActionRunnerList, GiteaActionRun, GiteaActionRunList, GiteaBranch, GiteaBranchProtection, GiteaContent, GiteaIssue, GiteaIssueComment, GiteaLabel, GiteaPullRequest, GiteaPullRequestReview, GiteaRepository, GiteaSearchResult, GiteaTree, GiteaWebhook } from "./types.js";

export class GiteaApiError extends Error {
  constructor(public readonly status: number, public readonly code: string, message: string) {
    super(message);
  }
}

type RequestOptions = { method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; query?: Record<string, string | number | undefined>; body?: unknown; allowEmptyResponse?: boolean };
type GiteaCombinedStatus = { state?: string; statuses?: Array<{ context?: string; status?: string }> };

import { GITEA_TESTED_MERGE_RANGE, giteaMergeCompatibility } from "./compatibility.js";
import { actionRunMatchesPullRequestNumber, isManagedValidationWorkflowPath, managedValidationWorkflowPullRequestNumber } from "./policy.js";

const ACTION_JOBS_PAGE_SIZE = 100;
const ACTION_JOBS_MAX_PAGES = 10;
const ACTION_RUNS_PAGE_SIZE = 100;
const ACTION_RUNS_MAX_PAGES = 10;

const runIsNewer = (candidate: GiteaActionRun, current: GiteaActionRun): boolean =>
  candidate.run_number > current.run_number
  || (candidate.run_number === current.run_number && (candidate.run_attempt ?? 0) > (current.run_attempt ?? 0))
  || (candidate.run_number === current.run_number && (candidate.run_attempt ?? 0) === (current.run_attempt ?? 0) && candidate.id > current.id);

export class GiteaClient {
  private readonly apiBase: string;

  constructor(baseUrl: string, private readonly token: string, private readonly fetcher: typeof fetch = fetch) {
    this.apiBase = `${baseUrl.replace(/\/+$/, "")}/api/v1`;
  }

  private async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const url = new URL(`${this.apiBase}${path}`);
    for (const [key, value] of Object.entries(options.query ?? {})) if (value !== undefined) url.searchParams.set(key, String(value));
    const response = await this.fetcher(url, {
      method: options.method ?? "GET",
      headers: {
        Accept: "application/json",
        Authorization: `token ${this.token}`,
        ...(options.body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      const payload = await response.json().catch(() => undefined) as { message?: string } | undefined;
      throw new GiteaApiError(response.status, `GITEA_HTTP_${response.status}`, payload?.message ?? `Gitea request failed with HTTP ${response.status}`);
    }
    if (response.status === 204) return undefined as T;
    if (options.allowEmptyResponse) {
      const body = await response.text();
      return body.trim() ? JSON.parse(body) as T : undefined as T;
    }
    return await response.json() as T;
  }

  getCurrentUser() { return this.request<{ id: number; login: string; full_name?: string }>("/user"); }
  createRepository(input: CreateGiteaRepositoryInput) {
    return this.request<GiteaRepository>("/user/repos", {
      method: "POST",
      body: {
        name: input.name,
        description: input.description,
        private: input.private,
        auto_init: input.autoInit ?? true,
        default_branch: input.defaultBranch ?? "main",
      },
    });
  }
  async listRepositories() {
    const repositories: GiteaRepository[] = [];
    const seenIds = new Set<number>();
    for (let page = 1; page <= 10; page += 1) {
      const batch = await this.request<GiteaRepository[]>("/user/repos", { query: { limit: 100, page } });
      if (!Array.isArray(batch)) throw new GiteaApiError(502, "GITEA_INVENTORY_INVALID", "Gitea returned an invalid repository inventory page.");
      // Gitea may clamp limit=100 to a smaller server-configured page size.
      // Only an empty page proves exhaustion without trusting arbitrary Link URLs.
      if (!batch.length) return repositories;
      for (const repository of batch) {
        if (!Number.isSafeInteger(repository.id) || repository.id <= 0 || seenIds.has(repository.id)) {
          throw new GiteaApiError(502, "GITEA_INVENTORY_NONADVANCING", "Gitea repository pagination returned invalid or repeated identities; inventory is incomplete.");
        }
        seenIds.add(repository.id);
      }
      repositories.push(...batch);
    }
    throw new GiteaApiError(502, "GITEA_INVENTORY_LIMIT_EXCEEDED", "Gitea repository inventory exceeded the bounded pagination window; no partial inventory was returned.");
  }
  getRepository(owner: string, repository: string) { return this.request<GiteaRepository>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}`); }
  listBranches(owner: string, repository: string) { return this.request<GiteaBranch[]>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/branches`, { query: { limit: 100 } }); }
  getBranch(owner: string, repository: string, branch: string) { return this.request<GiteaBranch>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/branches/${encodeURIComponent(branch)}`); }
  compareCommits(owner: string, repository: string, base: string, head: string) {
    return this.request<{ total_commits: number }>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/compare/${encodeURIComponent(base)}..${encodeURIComponent(head)}`);
  }

  getBranchProtection(owner: string, repository: string, branch: string) {
    return this.request<GiteaBranchProtection>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/branch_protections/${encodeURIComponent(branch)}`);
  }

  async listPullRequestReviews(owner: string, repository: string, number: number) {
    const reviews: GiteaPullRequestReview[] = [];
    const identities = new Set<number>();
    for (let page = 1; page <= 11; page += 1) {
      const batch = await this.request<GiteaPullRequestReview[]>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/pulls/${number}/reviews`, { query: { limit: 100, page } });
      if (!Array.isArray(batch) || batch.length > 100) throw new GiteaApiError(502, "GITEA_REVIEW_INVALID", "Review pagination is invalid.");
      // Servers may clamp the requested limit. Only an empty page proves
      // exhaustion; a short page must not hide an outstanding blocking review.
      if (batch.length === 0) return reviews;
      if (reviews.length + batch.length > 500) throw new GiteaApiError(502, "GITEA_REVIEW_TRUNCATED", "Review history exceeds the bounded verification window.");
      for (const review of batch) {
        if (!review || !Number.isSafeInteger(review.id) || review.id <= 0 || identities.has(review.id)) throw new GiteaApiError(502, "GITEA_REVIEW_INVALID", "Review pagination returned invalid or repeated identities.");
        identities.add(review.id);
      }
      reviews.push(...batch);
    }
    throw new GiteaApiError(502, "GITEA_REVIEW_TRUNCATED", "Review pagination did not reach a complete bounded result.");
  }

  getCombinedCommitStatus(owner: string, repository: string, sha: string) {
    return this.request<GiteaCombinedStatus>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/commits/${encodeURIComponent(sha)}/status`);
  }

  async waitForRequiredPullRequestChecks(owner: string, repository: string, branch: string, headSha: string, options: { timeoutMs?: number; pollIntervalMs?: number } = {}) {
    let protection: GiteaBranchProtection;
    try { protection = await this.getBranchProtection(owner, repository, branch); }
    catch (error) {
      if (error instanceof GiteaApiError && error.status === 404) return { requiredContexts: [], state: "not-required" as const };
      throw error;
    }
    const requiredContexts = protection.enable_status_check ? (protection.status_check_contexts ?? []).filter(Boolean) : [];
    if (!requiredContexts.length) return { requiredContexts, state: "not-required" as const };
    const timeoutMs = options.timeoutMs ?? 8_000;
    const pollIntervalMs = options.pollIntervalMs ?? 2_000;
    const deadline = Date.now() + timeoutMs;
    while (true) {
      const combined = await this.getCombinedCommitStatus(owner, repository, headSha);
      const latestByContext = new Map<string, string>();
      for (const status of combined.statuses ?? []) if (status.context && !latestByContext.has(status.context)) latestByContext.set(status.context, status.status ?? "");
      const states = requiredContexts.map((context) => latestByContext.get(context));
      if (states.every((state) => state === "success")) return { requiredContexts, state: "success" as const };
      if (states.some((state) => state === "failure" || state === "error")) throw new GiteaApiError(409, "GITEA_REQUIRED_CHECKS_FAILED", "A required pull-request check failed for the exact head commit");
      if (Date.now() >= deadline) throw new GiteaApiError(409, "GITEA_REQUIRED_CHECKS_PENDING", "Required pull-request checks did not finish before the bounded merge deadline");
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
    }
  }

  getContents(owner: string, repository: string, path: string, ref?: string) {
    const encodedPath = path.split("/").map(encodeURIComponent).join("/");
    const suffix = encodedPath ? `/${encodedPath}` : "";
    return this.request<GiteaContent | GiteaContent[]>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/contents${suffix}`, { query: { ref } });
  }

  /** One recursive tree listing (paths, blob shas and sizes) instead of one request per directory. */
  getRecursiveTree(owner: string, repository: string, sha: string, perPage = 1_000) {
    return this.request<GiteaTree>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/git/trees/${encodeURIComponent(sha)}`, { query: { recursive: "true", per_page: perPage, page: 1 } });
  }

  searchCode(owner: string, repository: string, query: string, ref?: string) {
    return this.request<{ total_count?: number; data?: GiteaSearchResult[] } | GiteaSearchResult[]>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/search/code`, { query: { q: query, ref, limit: 50 } });
  }

  createBranch(owner: string, repository: string, branch: string, sourceBranch: string) {
    return this.request<GiteaBranch>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/branches`, {
      method: "POST", body: { new_branch_name: branch, old_branch_name: sourceBranch },
    });
  }

  createFile(owner: string, repository: string, path: string, branch: string, content: string, message: string) {
    return this.request<unknown>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/contents/${path.split("/").map(encodeURIComponent).join("/")}`, {
      method: "POST", body: { branch, content: Buffer.from(content, "utf8").toString("base64"), message },
    });
  }

  updateFile(owner: string, repository: string, path: string, branch: string, sha: string, content: string, message: string) {
    return this.request<unknown>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/contents/${path.split("/").map(encodeURIComponent).join("/")}`, {
      method: "PUT", body: { branch, sha, content: Buffer.from(content, "utf8").toString("base64"), message },
    });
  }

  deleteFile(owner: string, repository: string, path: string, branch: string, sha: string, message: string) {
    return this.request<unknown>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/contents/${path.split("/").map(encodeURIComponent).join("/")}`, {
      method: "DELETE", body: { branch, sha, message },
    });
  }

  listPullRequests(owner: string, repository: string, state: "open" | "closed" | "all" = "open") {
    return this.request<GiteaPullRequest[]>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/pulls`, { query: { state, limit: 50 } });
  }

  getPullRequest(owner: string, repository: string, number: number) {
    return this.request<GiteaPullRequest>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/pulls/${number}`);
  }

  createPullRequest(owner: string, repository: string, input: { title: string; body: string; head: string; base: string }) {
    return this.request<GiteaPullRequest>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/pulls`, { method: "POST", body: input });
  }

  async getUpstreamCompatibility() {
    const payload = await this.request<{ version?: unknown } | null>("/version");
    return {
      source: "upstream:/api/v1/version",
      testedRange: GITEA_TESTED_MERGE_RANGE,
      checkedAt: new Date().toISOString(),
      ...giteaMergeCompatibility(payload?.version),
    };
  }

  private async getMergeStrategyKey(): Promise<"Do" | "do"> {
    // A server upgrade must not inherit an indefinitely cached merge contract.
    const compatibility = await this.getUpstreamCompatibility();
    if (!compatibility.supported || !compatibility.strategyKey) throw new GiteaApiError(500, "GITEA_VERSION_UNSUPPORTED", `Gitea upstream merge negotiation failed: ${compatibility.reason}; tested ${compatibility.testedRange}`);
    return compatibility.strategyKey;
  }

  async mergePullRequest(owner: string, repository: string, number: number, input: { method: "merge" | "rebase" | "rebase-merge" | "squash" | "fast-forward-only"; headCommitId: string }) {
    const strategyKey = await this.getMergeStrategyKey();
    return this.request<unknown>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/pulls/${number}/merge`, {
      method: "POST",
      allowEmptyResponse: true,
      body: {
        [strategyKey]: input.method,
        head_commit_id: input.headCommitId,
        force_merge: false,
        merge_when_checks_succeed: false,
        delete_branch_after_merge: false,
      },
    });
  }

  deleteBranch(owner: string, repository: string, branch: string) {
    return this.request<void>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/branches/${encodeURIComponent(branch)}`, { method: "DELETE", allowEmptyResponse: true });
  }

  listIssues(owner: string, repository: string, state: "open" | "closed" | "all" = "open", page = 1, limit = 50) {
    return this.request<GiteaIssue[]>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/issues`, { query: { state, page, limit, type: "issues" } });
  }

  getIssue(owner: string, repository: string, issueNumber: number) {
    return this.request<GiteaIssue>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/issues/${issueNumber}`);
  }

  createIssue(owner: string, repository: string, input: { title: string; body: string; labels?: number[] }) {
    return this.request<GiteaIssue>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/issues`, { method: "POST", body: input });
  }

  editIssue(owner: string, repository: string, issueNumber: number, input: { title?: string; body?: string; state?: "open" | "closed" }) {
    return this.request<GiteaIssue>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/issues/${issueNumber}`, { method: "PATCH", body: input });
  }

  listIssueComments(owner: string, repository: string, issueNumber: number) {
    return this.request<GiteaIssueComment[]>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/issues/${issueNumber}/comments`, { query: { limit: 50 } });
  }

  createIssueComment(owner: string, repository: string, issueNumber: number, body: string) {
    return this.request<GiteaIssueComment>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/issues/${issueNumber}/comments`, { method: "POST", body: { body } });
  }

  listLabels(owner: string, repository: string) {
    return this.request<GiteaLabel[]>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/labels`, { query: { limit: 100 } });
  }

  createLabel(owner: string, repository: string, input: { name: string; color: string; description?: string }) {
    return this.request<GiteaLabel>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/labels`, { method: "POST", body: input });
  }

  replaceIssueLabels(owner: string, repository: string, issueNumber: number, labels: number[]) {
    return this.request<GiteaLabel[]>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/issues/${issueNumber}/labels`, { method: "PUT", body: { labels } });
  }

  async listActionRuns(owner: string, repository: string, input: { branch?: string; headSha?: string; pullRequestNumber?: number; limit?: number } = {}) {
    const path = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/actions/runs`;
    const query = (page?: number) => ({
      // Filtering by branch upstream hides native PR runs with head_branch="".
      // Exact-head callers perform branch/PR reconciliation in policy.ts.
      branch: input.headSha ? undefined : input.branch,
      head_sha: input.headSha,
      limit: input.headSha ? ACTION_RUNS_PAGE_SIZE : input.limit ?? 30,
      page: input.headSha ? page ?? 1 : undefined,
    });
    let response = await this.request<GiteaActionRunList>(path, { query: query(1) });
    if (!Array.isArray(response.workflow_runs)) throw new GiteaApiError(502, "GITEA_ACTION_RUNS_INVALID", "Gitea returned an invalid Actions run list");
    if (input.headSha) {
      if (!Number.isSafeInteger(response.total_count) || response.total_count < 0 || response.workflow_runs.length > ACTION_RUNS_PAGE_SIZE) {
        throw new GiteaApiError(502, "GITEA_ACTION_RUNS_INVALID", "Gitea returned an invalid exact-head Actions run page");
      }
      const workflowRuns = [...response.workflow_runs];
      const expectedCount = response.total_count;
      const seenRuns = new Set<string>();
      const addPage = (runs: GiteaActionRun[]) => {
        for (const run of runs) {
          if (!run || typeof run !== "object" || !Number.isSafeInteger(run.id) || run.id < 1
            || !Number.isSafeInteger(run.run_number) || run.run_number < 1
            || (run.run_attempt !== undefined && (!Number.isSafeInteger(run.run_attempt) || run.run_attempt < 1))
            || typeof run.path !== "string" || typeof run.event !== "string" || typeof run.head_sha !== "string") {
            throw new GiteaApiError(502, "GITEA_ACTION_RUNS_INVALID", "Gitea returned an invalid exact-head Actions run");
          }
          const identity = `${run.id}:${run.run_attempt ?? 0}`;
          if (seenRuns.has(identity)) throw new GiteaApiError(502, "GITEA_ACTION_RUNS_INVALID", "Gitea repeated an exact-head Actions run");
          seenRuns.add(identity);
        }
      };
      addPage(workflowRuns);
      if (workflowRuns.length > expectedCount) throw new GiteaApiError(502, "GITEA_ACTION_RUNS_INVALID", "Gitea returned excess exact-head Actions runs");
      for (let page = 2; workflowRuns.length < expectedCount && page <= ACTION_RUNS_MAX_PAGES; page += 1) {
        const next = await this.request<GiteaActionRunList>(path, { query: query(page) });
        if (!Number.isSafeInteger(next.total_count) || next.total_count !== expectedCount || !Array.isArray(next.workflow_runs)
          || next.workflow_runs.length > ACTION_RUNS_PAGE_SIZE || next.workflow_runs.length === 0) {
          throw new GiteaApiError(502, "GITEA_ACTION_RUNS_TRUNCATED", "Gitea exact-head Actions run pagination was incomplete or changed");
        }
        addPage(next.workflow_runs);
        workflowRuns.push(...next.workflow_runs);
        if (workflowRuns.length > expectedCount) throw new GiteaApiError(502, "GITEA_ACTION_RUNS_INVALID", "Gitea returned excess exact-head Actions runs");
      }
      if (workflowRuns.length !== expectedCount) throw new GiteaApiError(502, "GITEA_ACTION_RUNS_TRUNCATED", "Gitea exact-head Actions run list exceeded the bounded pagination limit");
      response = { ...response, workflow_runs: workflowRuns };
    }

    const latestByEvent = new Map<string, GiteaActionRun>();
    for (const run of response.workflow_runs) {
      if (!isManagedValidationWorkflowPath(run.path) || !["workflow_dispatch", "pull_request"].includes(run.event)) continue;
      if (input.headSha && run.head_sha !== input.headSha) continue;
      if (input.pullRequestNumber !== undefined && run.event === "pull_request"
        && !actionRunMatchesPullRequestNumber(run, input.pullRequestNumber)) continue;
      const group = run.event === "pull_request"
        ? `${run.event}:${managedValidationWorkflowPullRequestNumber(run.path) ?? run.pull_requests?.find((pr) => pr.number !== undefined)?.number ?? "unbound"}`
        : run.event;
      const current = latestByEvent.get(group);
      if (!current || runIsNewer(run, current)) latestByEvent.set(group, run);
    }

    const jobLists = await Promise.all([...latestByEvent.values()].map(async (run) => ({
      key: `${run.id}:${run.run_attempt ?? 0}`,
      jobs: await this.listActionRunJobs(owner, repository, run.id, run.run_attempt),
    })));
    const jobsByRun = new Map(jobLists.map(({ key, jobs }) => [key, jobs]));
    return {
      ...response,
      workflow_runs: response.workflow_runs.map((run) => {
        const jobs = jobsByRun.get(`${run.id}:${run.run_attempt ?? 0}`);
        return jobs ? { ...run, jobs } : run;
      }),
    };
  }

  private async listActionRunJobs(owner: string, repository: string, runId: number, runAttempt?: number) {
    if (!Number.isSafeInteger(runId) || runId < 1 || (runAttempt !== undefined && (!Number.isSafeInteger(runAttempt) || runAttempt < 0))) {
      throw new GiteaApiError(502, "GITEA_ACTION_RUN_INVALID", "Gitea returned invalid workflow run identity");
    }
    const runPath = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/actions/runs/${runId}`;
    const attemptPath = Number.isSafeInteger(runAttempt) && runAttempt! > 0 ? `/attempts/${runAttempt}` : "";
    const path = `${runPath}${attemptPath}/jobs`;
    const jobs = [];
    let expectedCount: number | undefined;
    for (let page = 1; page <= ACTION_JOBS_MAX_PAGES; page += 1) {
      const result = await this.request<GiteaActionJobList>(path, {
        query: { page, limit: ACTION_JOBS_PAGE_SIZE },
      });
      if (!Number.isSafeInteger(result.total_count) || result.total_count < 0 || !Array.isArray(result.jobs) || result.jobs.length > ACTION_JOBS_PAGE_SIZE) {
        throw new GiteaApiError(502, "GITEA_ACTION_JOBS_INVALID", "Gitea returned an invalid Actions job page");
      }
      if (expectedCount !== undefined && result.total_count !== expectedCount) {
        throw new GiteaApiError(502, "GITEA_ACTION_JOBS_CHANGED", "Gitea Actions job pages changed during validation");
      }
      expectedCount = result.total_count;
      const seenIds = new Set(jobs.map((job) => job.id));
      for (const job of result.jobs) {
        if (!job || typeof job !== "object" || !Number.isSafeInteger(job.id) || job.id < 1 || seenIds.has(job.id)) {
          throw new GiteaApiError(502, "GITEA_ACTION_JOBS_INVALID", "Gitea returned invalid or duplicate Actions job identities");
        }
        seenIds.add(job.id);
      }
      jobs.push(...result.jobs);
      if (jobs.length > expectedCount) throw new GiteaApiError(502, "GITEA_ACTION_JOBS_INVALID", "Gitea returned duplicate or excess Actions jobs");
      if (jobs.length === expectedCount) return jobs;
      if (result.jobs.length === 0) throw new GiteaApiError(502, "GITEA_ACTION_JOBS_TRUNCATED", "Gitea Actions job pagination was incomplete");
    }
    throw new GiteaApiError(502, "GITEA_ACTION_JOBS_TRUNCATED", "Gitea Actions job list exceeded the bounded pagination limit");
  }

  listUserActionRunners() {
    return this.request<GiteaActionRunnerList>("/user/actions/runners");
  }

  listUserActionJobs(input: { limit?: number; page?: number; status?: "pending" | "waiting" | "queued" | "in_progress" | "failure" | "success" | "skipped" } = {}) {
    return this.request<GiteaActionJobList>("/user/actions/jobs", {
      query: { status: input.status, limit: input.limit ?? 50, page: input.page ?? 1, sort: "id", order: "desc" },
    });
  }

  listRepositoryWebhooks(owner: string, repository: string) {
    return this.request<GiteaWebhook[]>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/hooks`, { query: { limit: 100 } });
  }

  createRepositoryWebhook(owner: string, repository: string, input: { url: string; secret: string; events?: string[] }) {
    return this.request<GiteaWebhook>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/hooks`, {
      method: "POST", body: { type: "gitea", active: true, events: input.events ?? ["pull_request", "issues", "issue_comment"], config: { url: input.url, content_type: "json", secret: input.secret } },
    });
  }

  editRepositoryWebhook(owner: string, repository: string, hookId: number, input: { url: string; secret: string; events: string[] }) {
    return this.request<GiteaWebhook>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/hooks/${hookId}`, {
      method: "PATCH", body: { active: true, events: input.events, config: { url: input.url, content_type: "json", secret: input.secret } },
    });
  }

  deleteRepositoryWebhook(owner: string, repository: string, hookId: number) {
    return this.request<void>(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/hooks/${hookId}`, { method: "DELETE" });
  }
}
