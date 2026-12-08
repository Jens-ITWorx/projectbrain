import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Fastify from "fastify";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { loadEnv } from "../src/config/env.js";

const state = vi.hoisted(() => ({
  delivery: {} as Record<string, unknown>, merged: false, approvals: 0, role: "owner",
  branchHead: undefined as string | undefined,
  client: {
    getRepository: vi.fn(), getBranch: vi.fn(), getBranchProtection: vi.fn(), getPullRequest: vi.fn(),
    listPullRequests: vi.fn(), listPullRequestReviews: vi.fn(), compareCommits: vi.fn(),
    listActionRuns: vi.fn(), waitForRequiredPullRequestChecks: vi.fn(),
    createPullRequest: vi.fn(), mergePullRequest: vi.fn(), deleteBranch: vi.fn(),
  },
  progress: vi.fn(),
  recordReceipt: vi.fn(),
  finishedOperations: [] as Array<Record<string, unknown>>,
  mergeThrowsAfterCommit: false,
  readbackThrowsAfterCommit: false,
}));
const head = "a".repeat(40), base = "b".repeat(40);
const link = { id: "link", projectId: "project", projectSlug: "phoenix", owner: "Jens", repository: "Phoenix", fullName: "Jens/Phoenix", defaultBranch: "main", accessMode: "read_write" };
vi.mock("../src/integrations/gitea/service.js", async (original) => ({ ...await original<object>(),
  getGiteaClient: () => state.client, getLinkedRepository: async () => link,
  listProjectRepositories: async () => [link],
  prepareExternalOperation: async () => ({ operationId: "operation" }), markExternalOperationExecuting: async () => ({}),
  finishExternalOperation: async (_operationId: string, input: Record<string, unknown>) => { state.finishedOperations.push(input); return { targetJson: {}, projectId: "project", actor: "owner", action: "test" }; },
  recordMcpAudit: async () => ({}),
}));
vi.mock("../src/repositories/featureDeliveryRepository.js", async (original) => ({ ...await original<object>(),
  getFeatureDelivery: async () => state.delivery,
  openFeatureDeliveryPullRequest: async () => state.delivery,
  reconcileFeatureDeliveryPullRequest: async () => state.delivery,
  recordFeatureDeliveryProgress: (...args: unknown[]) => state.progress(...args),
  recordFeatureDeliverySourceReviewEvidence: (...args: unknown[]) => state.recordReceipt(...args),
}));
vi.mock("../src/repositories/findingRepository.js", async (original) => ({ ...await original<object>(), queueFindingVerificationForDelivery: async () => undefined }));
import { createProjectBrainMcpServer } from "../src/mcp/server.js";
import { registerGiteaIntegrationRoutes } from "../src/routes/giteaIntegration.js";
import { hasAutonomyDeliveryCompletionEvidence } from "../src/repositories/autonomyCompletionEvidence.js";

const env = loadEnv({ NODE_ENV: "test", PROJECTBRAIN_OWNER_USERNAME: "owner", PROJECTBRAIN_OWNER_PASSWORD: "synthetic-test-password",
  PROJECTBRAIN_AUTH_SECRET: "synthetic-test-secret-at-least-thirty-two-characters",
  PROJECTBRAIN_GITEA_URL: "https://gitea.example.test", PROJECTBRAIN_GITEA_TOKEN: "synthetic-token-at-least-twenty-characters",
  PROJECTBRAIN_GITEA_MERGE_POLICIES_JSON: JSON.stringify([{ owner: "Jens", name: "Phoenix", repository_id: 42, default_branch: "main", validation_mode: "protected_source" }]),
});
const cleanup: Array<() => Promise<unknown>> = [];
const pull = () => ({ number: 12, title: "A reviewed change", html_url: "https://gitea.example.test/Jens/Phoenix/pulls/12",
  state: state.merged ? "closed" : "open", merged: state.merged, draft: false, mergeable: true,
  head: { ref: "projectbrain/change", sha: head }, base: { ref: "main", sha: base }, merge_commit_sha: state.merged ? "c".repeat(40) : undefined,
  merged_at: state.merged ? "2026-10-19T12:00:00.000Z" : undefined,
});

beforeEach(() => {
  vi.clearAllMocks(); state.merged = false; state.approvals = 0; state.role = "owner"; state.branchHead = undefined;
  state.finishedOperations = []; state.mergeThrowsAfterCommit = false; state.readbackThrowsAfterCommit = false;
  state.delivery = { id: "delivery", approvalState: "approved", spec: { status: "validating", repositoryId: "link", branch: "projectbrain/change", headSha: head,
    validationResults: [], currentValidationResults: [{ command: "local tests", provider: null, status: "passed", headSha: head, scope: "current" }],
  } };
  state.client.getRepository.mockResolvedValue({ id: 42, owner: { login: "Jens" }, name: "Phoenix", full_name: "Jens/Phoenix", default_branch: "main" });
  state.client.getBranch.mockImplementation(async (_owner, _repo, branch) => ({ name: branch, protected: branch === "main", commit: { id: branch === "main" ? base : state.merged && state.branchHead ? state.branchHead : head } }));
  state.client.getBranchProtection.mockImplementation(async () => ({ branch_name: "main", enable_push: false, enable_force_push: false,
    enable_status_check: false, status_check_contexts: [], enable_push_whitelist: false, enable_force_push_allowlist: false,
    enable_bypass_allowlist: false, required_approvals: state.approvals, block_on_outdated_branch: true }));
  state.client.listPullRequestReviews.mockResolvedValue([]); state.client.compareCommits.mockResolvedValue({ total_commits: 0 });
  state.client.listPullRequests.mockResolvedValue([]); state.client.getPullRequest.mockImplementation(async () => {
    if (state.merged && state.readbackThrowsAfterCommit) throw new Error("synthetic readback timeout after commit");
    return pull();
  });
  state.client.createPullRequest.mockImplementation(async () => pull());
  state.client.mergePullRequest.mockImplementation(async () => { state.merged = true; if (state.mergeThrowsAfterCommit) throw new Error("synthetic connection reset after commit"); });
  state.progress.mockResolvedValue(state.delivery);
  state.recordReceipt.mockImplementation(async (evidence: Record<string, unknown>) => {
    const spec = (state.delivery as { spec: Record<string, unknown> }).spec;
    spec.sourceReviewEvidence = { ...evidence, provider: "protected_source", verifiedAt: "2026-10-19T12:00:01.000Z" };
  });
});
afterEach(async () => { for (const close of cleanup.splice(0)) await close(); });

async function invoke(surface: "REST" | "MCP", action: "create" | "merge" | "sync" | "report", configured = true, deleteBranch = false) {
  const selectedEnv = configured ? env : { ...env, PROJECTBRAIN_GITEA_MERGE_POLICIES_JSON: "[]" };
  if (action === "merge" && !state.merged) Object.assign((state.delivery as { spec: object }).spec, { status: "pull_request_open", pullRequest: { number: 12 } });
  if (surface === "MCP") {
    const server = createProjectBrainMcpServer(selectedEnv, "synthetic-owner");
    const client = new Client({ name: "isolated-policy-test", version: "1.0.0" });
    const [ct, st] = InMemoryTransport.createLinkedPair(); await server.connect(st); await client.connect(ct);
    cleanup.push(async () => { await client.close(); await server.close(); });
    const name = action === "create" ? "complete_feature_delivery" : action === "merge" ? "merge_feature_delivery" : action === "sync" ? "sync_feature_validation" : "record_feature_validation";
    const args = { project_id: "project", delivery_id: "delivery", ...(action === "create" ? { title: "A reviewed change" } : action === "merge" ? { expected_head_sha: head, delete_branch: deleteBranch } : action === "report" ? { results: [{ command: "local tests", provider: null, status: "passed" }], ready_for_review: true } : {}) };
    const response = await client.callTool({ name, arguments: { ...args, validationMode: "protected_source", validation_mode: "protected_source" } });
    return { ok: response.isError !== true, body: JSON.stringify(response) };
  }
  const app = Fastify();
  app.addHook("onRequest", async (request) => { request.authUser = { id: "owner", username: "owner", role: state.role } as typeof request.authUser; });
  await registerGiteaIntegrationRoutes(app, { env: selectedEnv }); cleanup.push(() => app.close());
  const url = action === "create" ? "/api/projects/project/gitea/pull-requests" : action === "merge" ? "/api/projects/project/gitea/pull-requests/12/merge" : "/api/projects/project/feature-deliveries/delivery/validation/sync";
  const payload = action === "create" ? { deliveryId: "delivery", branch: "projectbrain/change", title: "A reviewed change" } : action === "merge" ? { deliveryId: "delivery", expectedHeadSha: head, deleteBranch } : {};
  const response = await app.inject({ method: "POST", url, payload: { ...payload, validationMode: "protected_source", validation_mode: "protected_source" } });
  return { ok: response.statusCode >= 200 && response.statusCode < 300, body: response.body };
}

describe.each(["REST", "MCP"] as const)("%s protected-source delivery", (surface) => {
  it.each(["create", "merge", "sync"] as const)("%s uses native source policy without any Actions call", async (action) => {
    const result = await invoke(surface, action);
    expect(result, result.body).toMatchObject({ ok: true });
    expect(result.body).toContain("protected_source");
    expect(state.client.listActionRuns).not.toHaveBeenCalled();
    expect(state.client.waitForRequiredPullRequestChecks).not.toHaveBeenCalled();
    if (action === "merge") {
      expect(state.client.mergePullRequest).toHaveBeenCalledWith("Jens", "Phoenix", 12, expect.objectContaining({ headCommitId: head }));
      expect(state.recordReceipt).toHaveBeenCalledWith(expect.objectContaining({ repositoryId: 42, policySha256: expect.stringMatching(/^[0-9a-f]{64}$/), baseSha: base, headSha: head, pullRequestNumber: 12, mergeCommitSha: "c".repeat(40) }));
      expect(result.body).toContain("sourceReviewEvidence");
    }
  });
  it("reports a partial external merge when its trusted receipt cannot be persisted", async () => {
    state.recordReceipt.mockRejectedValueOnce(new Error("database unavailable"));
    const result = await invoke(surface, "merge");
    expect(state.merged).toBe(true);
    expect(result.ok).toBe(false);
    expect(result.body).toContain("FEATURE_DELIVERY_MERGE_RECEIPT_PERSISTENCE_FAILED");
    if (surface === "REST") expect(state.finishedOperations).toContainEqual(expect.objectContaining({ status: "unknown", errorCode: "FEATURE_DELIVERY_MERGE_RECEIPT_PERSISTENCE_FAILED" }));
    else expect(result.body).toContain("manual_reconciliation");
  });
  it.each(["merge request", "post-merge readback"] as const)("keeps a %s failure after the remote commit in an unknown state", async (failurePoint) => {
    if (failurePoint === "merge request") state.mergeThrowsAfterCommit = true;
    else state.readbackThrowsAfterCommit = true;
    const result = await invoke(surface, "merge", true, true);
    expect(state.merged).toBe(true);
    expect(result.ok).toBe(false);
    expect(result.body).toContain("FEATURE_DELIVERY_MERGE_UNCONFIRMED");
    expect(state.client.mergePullRequest).toHaveBeenCalledOnce();
    expect(state.client.deleteBranch).not.toHaveBeenCalled();
    expect(state.recordReceipt).not.toHaveBeenCalled();
    if (surface === "REST") expect(state.finishedOperations).toContainEqual(expect.objectContaining({ status: "unknown", errorCode: "FEATURE_DELIVERY_MERGE_UNCONFIRMED" }));
    else expect(result.body).toContain("manual_reconciliation");
  });
  it("retains review requirements and never calls the merger on missing approval", async () => {
    state.approvals = 1;
    const result = await invoke(surface, "merge");
    expect(result.ok).toBe(false);
    expect(result.body).toContain("GITEA_APPROVAL_REQUIRED");
    expect(state.client.mergePullRequest).not.toHaveBeenCalled();
    expect(state.client.listActionRuns).not.toHaveBeenCalled();
  });
  it("does not open a PR using local evidence bound to a different head", async () => {
    (state.delivery as { spec: { headSha: string } }).spec.headSha = "d".repeat(40);
    const result = await invoke(surface, "create");
    expect(result.ok).toBe(false);
    expect(result.body).toContain("FEATURE_DELIVERY_LOCAL_REPORT_REQUIRED");
    expect(state.client.createPullRequest).not.toHaveBeenCalled();
  });
  it("denies a source-ref change at the final recheck even at the identical SHA", async () => {
    let reads = 0;
    state.client.getPullRequest.mockImplementation(async () => {
      const value = pull();
      if (++reads >= 4) value.head.ref = "projectbrain/another-delivery";
      return value;
    });
    const result = await invoke(surface, "merge");
    expect(result.ok).toBe(false);
    expect(state.client.mergePullRequest).not.toHaveBeenCalled();
  });
  it("does not record a receipt when the post-merge PR binding differs", async () => {
    let reads = 0;
    state.client.getPullRequest.mockImplementation(async () => {
      const value = pull();
      if (++reads >= 5 && state.merged) value.head.ref = "projectbrain/replaced";
      return value;
    });
    const result = await invoke(surface, "merge");
    expect(state.merged).toBe(true);
    expect(result.ok).toBe(false);
    expect(result.body).toContain("FEATURE_DELIVERY_MERGE_UNCONFIRMED");
    expect(state.recordReceipt).not.toHaveBeenCalled();
  });
  it("ignores caller-selected mode when operator policy is absent", async () => {
    const result = await invoke(surface, "create", false);
    expect(result.ok).toBe(false);
    expect(result.body).toContain("FEATURE_DELIVERY_CI_EVIDENCE_REQUIRED");
    expect(state.client.createPullRequest).not.toHaveBeenCalled();
    expect(state.client.mergePullRequest).not.toHaveBeenCalled();
  });
});

it("refuses MCP already-merged replay when the stored protected receipt does not match live policy and completion evidence", async () => {
  state.merged = true;
  const spec = (state.delivery as { spec: Record<string, unknown> }).spec;
  Object.assign(spec, { status: "merged", baseBranch: "main", pullRequest: { number: 12, mergeCommitSha: "c".repeat(40), mergedAt: "2026-10-19T12:00:00.000Z" }, sourceReviewEvidence: {
    provider: "protected_source", repositoryId: 999, policySha256: "e".repeat(64), branch: "projectbrain/change", defaultBranch: "main",
    baseSha: base, pullRequestNumber: 12, headSha: head, mergeCommitSha: "c".repeat(40), mergedAt: "2026-10-19T12:00:00.000Z", verifiedAt: "2026-10-19T12:00:01.000Z",
  } });
  expect(hasAutonomyDeliveryCompletionEvidence(spec as never)).toBe(true);
  const result = await invoke("MCP", "merge", true, true);
  expect(result.ok).toBe(false);
  expect(result.body).toContain("FEATURE_DELIVERY_SOURCE_RECEIPT_MISSING");
  expect(state.client.deleteBranch).not.toHaveBeenCalled();
  expect(state.recordReceipt).not.toHaveBeenCalled();
});

it("does not delete a branch whose head advanced after the confirmed merge", async () => {
  state.branchHead = "e".repeat(40);
  const result = await invoke("REST", "merge", true, true);
  expect(result.ok).toBe(true);
  expect(result.body).toContain("FEATURE_DELIVERY_MERGE_HEAD_CONFLICT");
  expect(result.body).toContain('"branchDeleted":false');
  expect(state.client.deleteBranch).not.toHaveBeenCalled();
});

it("MCP local reports are bound by the server to the observed branch head", async () => {
  const result = await invoke("MCP", "report");
  expect(result, result.body).toMatchObject({ ok: true });
  expect(state.progress).toHaveBeenCalledWith("project", "delivery", expect.objectContaining({ headSha: head }), "synthetic-owner");
});
