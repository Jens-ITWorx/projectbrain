import { describe, expect, it, vi } from "vitest";
import { loadEnv } from "../src/config/env.js";
import type { AppEnv } from "../src/config/env.js";
import { GiteaClient } from "../src/integrations/gitea/client.js";
import type { GiteaRepository } from "../src/integrations/gitea/types.js";
import type { LinkedRepository } from "../src/integrations/gitea/service.js";
import {
  assertProtectedSourceBranch,
  assertProtectedSourcePullRequest,
  parseGiteaMergePolicies,
  resolveDeliveryMergePolicy,
} from "../src/integrations/gitea/mergePolicy.js";

const entry = {
  owner: "Jens",
  name: "Phoenix",
  repository_id: 501,
  default_branch: "main",
  validation_mode: "protected_source" as const,
};
const link: LinkedRepository = {
  id: "linked-repository-1",
  projectId: "project-1",
  projectSlug: "phoenix",
  projectName: "Phoenix",
  owner: "Jens",
  repository: "Phoenix",
  fullName: "Jens/Phoenix",
  defaultBranch: "main",
  accessMode: "read_write",
  role: "primary",
  isPrimary: true,
  syncStatus: "ready",
};
const metadata: GiteaRepository = {
  id: 501,
  name: "Phoenix",
  full_name: "Jens/Phoenix",
  private: true,
  archived: false,
  default_branch: "main",
  html_url: "https://gitea.example/Jens/Phoenix",
  updated_at: "2026-01-01T00:00:00Z",
  owner: { login: "Jens" },
};
const env = (rows: unknown[] = [entry]) => ({
  PROJECTBRAIN_GITEA_MERGE_POLICIES_JSON: JSON.stringify(rows),
}) as AppEnv;
const fakeClient = (overrides: Record<string, unknown> = {}) => ({
  getRepository: vi.fn(async () => metadata),
  getBranch: vi.fn(async (_owner: string, _repo: string, branch: string) => ({
    name: branch,
    commit: { id: "b".repeat(40) },
    protected: true,
  })),
  compareCommits: vi.fn(async () => ({ total_commits: 0 })),
  listActionRuns: vi.fn(async () => { throw new Error("Actions must not be read for protected-source mode"); }),
  getBranchProtection: vi.fn(async () => ({
    branch_name: "main",
    enable_push: false,
    enable_force_push: false,
    enable_status_check: false,
    status_check_contexts: [],
    enable_push_whitelist: false,
    enable_force_push_allowlist: false,
    enable_bypass_allowlist: false,
    required_approvals: 1,
    block_on_rejected_reviews: true,
    block_on_outdated_branch: true,
  })),
  getPullRequest: vi.fn(async () => ({
    id: 1,
    number: 7,
    title: "Change",
    state: "open",
    html_url: "https://gitea.example/Jens/Phoenix/pulls/7",
    merged: false,
    mergeable: true,
    draft: false,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    head: { ref: "projectbrain/change", sha: "a".repeat(40) },
    base: { ref: "main", sha: "b".repeat(40) },
  })),
  listPullRequestReviews: vi.fn(async () => [{
    id: 9,
    state: "APPROVED",
    commit_id: "a".repeat(40),
    user: { login: "reviewer" },
    submitted_at: "2026-01-01T00:00:00Z",
  }]),
  ...overrides,
}) as unknown as GiteaClient;

describe("operator-owned Gitea merge policies", () => {
  it("defaults to CI mode when no repository is explicitly configured", async () => {
    const client = fakeClient();
    const policy = await resolveDeliveryMergePolicy(env([]), client, link);
    expect(policy.validationMode).toBe("ci_v1");
    expect(client.getRepository).not.toHaveBeenCalled();
  });

  it("requires closed unique exact-identity policy rows", () => {
    expect(parseGiteaMergePolicies("[]")).toEqual([]);
    expect(() => parseGiteaMergePolicies(JSON.stringify([{ ...entry, wild: true }]))).toThrow();
    expect(() => parseGiteaMergePolicies(JSON.stringify([entry, entry]))).toThrow();
    expect(() => parseGiteaMergePolicies('{"owner":"one","owner":"two"}')).toThrow();
    expect(() => parseGiteaMergePolicies(" ".repeat(65_537))).toThrow();
    expect(() => parseGiteaMergePolicies(`${"[".repeat(33)}null${"]".repeat(33)}`)).toThrow();
  });

  it("loads an empty CI-default configuration and denies malformed startup policy", () => {
    const base = {
      NODE_ENV: "test",
      PROJECTBRAIN_OWNER_USERNAME: "owner",
      PROJECTBRAIN_OWNER_PASSWORD: "test-password-at-least-12",
      PROJECTBRAIN_AUTH_SECRET: "test-secret-with-at-least-thirty-two-characters",
    };
    expect(loadEnv(base).PROJECTBRAIN_GITEA_MERGE_POLICIES_JSON).toBe("[]");
    expect(() => loadEnv({ ...base, PROJECTBRAIN_GITEA_MERGE_POLICIES_JSON: "[{}]" })).toThrow(
      "PROJECTBRAIN_GITEA_MERGE_POLICIES_JSON is invalid",
    );
  });

  it("reads a bounded native PR-review page through the typed Gitea client", async () => {
    let requested: URL | undefined;
    const client = new GiteaClient("https://gitea.example", "synthetic-test-token", async (input) => {
      requested = new URL(String(input));
      return new Response(JSON.stringify([]), { status: 200, headers: { "Content-Type": "application/json" } });
    });
    await expect(client.listPullRequestReviews("Jens", "Phoenix", 7)).resolves.toEqual([]);
    expect(requested?.pathname).toBe("/api/v1/repos/Jens/Phoenix/pulls/7/reviews");
    expect(requested?.searchParams.get("limit")).toBe("100");
  });

  it("exhausts server-clamped review pages before accepting review history", async () => {
    const seen: number[] = [];
    const reader = new GiteaClient("https://gitea.example", "synthetic-test-token", async (input) => {
      const page = Number(new URL(String(input)).searchParams.get("page"));
      seen.push(page);
      const rows = page === 1 ? [{ id: 1, state: "APPROVED", commit_id: "a".repeat(40), user: { login: "approver" }, submitted_at: "2026-01-01T00:00:00Z" }]
        : page === 2 ? [{ id: 2, state: "REQUEST_CHANGES", commit_id: "a".repeat(40), user: { login: "blocker" }, submitted_at: "2026-01-01T00:00:01Z" }] : [];
      return new Response(JSON.stringify(rows), { status: 200 });
    });
    const client = fakeClient({ listPullRequestReviews: () => reader.listPullRequestReviews("Jens", "Phoenix", 7) });
    const policy = await resolveDeliveryMergePolicy(env(), client, link);
    await expect(assertProtectedSourcePullRequest(client, link, 7, "a".repeat(40), policy, "projectbrain/change"))
      .rejects.toMatchObject({ code: "GITEA_BLOCKING_REVIEW" });
    expect(seen).toEqual([1, 2, 3]);
  });

  it.each(["repeated", "never_empty", "malformed"])("rejects %s review pagination without a partial result", async (mode) => {
    let reads = 0;
    const reader = new GiteaClient("https://gitea.example", "synthetic-test-token", async () => {
      reads += 1;
      return new Response(JSON.stringify(mode === "malformed" ? {} : [{ id: mode === "repeated" ? 1 : reads }]), { status: 200 });
    });
    await expect(reader.listPullRequestReviews("Jens", "Phoenix", 7)).rejects.toBeInstanceOf(Error);
    expect(reads).toBeLessThanOrEqual(11);
  });

  it("resolves protected-source only after live Gitea and linked identity match", async () => {
    const client = fakeClient();
    const policy = await resolveDeliveryMergePolicy(env(), client, link);
    expect(policy.validationMode).toBe("protected_source");
    expect(policy.repositoryId).toBe(501);
    expect(policy.policySha256).toMatch(/^[0-9a-f]{64}$/);
    expect(client.getRepository).toHaveBeenCalledWith("Jens", "Phoenix");
    await assertProtectedSourceBranch(client, link, policy);
    expect(client.listActionRuns).not.toHaveBeenCalled();
  });

  it("rejects a repository ID or link mismatch rather than inferring source mode", async () => {
    const client = fakeClient({ getRepository: vi.fn(async () => ({ ...metadata, id: 502 })) });
    await expect(resolveDeliveryMergePolicy(env(), client, link)).rejects.toMatchObject({ code: "GITEA_MERGE_POLICY_MISMATCH" });
    const mismatchedLink = { ...link, defaultBranch: "trunk" };
    await expect(resolveDeliveryMergePolicy(env(), fakeClient(), mismatchedLink)).rejects.toMatchObject({ code: "GITEA_MERGE_POLICY_MISMATCH" });
  });

  it.each([
    { enable_push: true },
    { enable_force_push: true },
    { enable_status_check: true },
    { status_check_contexts: ["required"] },
    { enable_bypass_allowlist: true },
    { branch_name: "other" },
  ])("denies source mode when protected default-branch rules drift: %o", async (change) => {
    const client = fakeClient({
      getBranchProtection: vi.fn(async () => ({
        branch_name: "main",
        enable_push: false,
        enable_force_push: false,
        enable_status_check: false,
        status_check_contexts: [],
        enable_push_whitelist: false,
        enable_force_push_allowlist: false,
        enable_bypass_allowlist: false,
        required_approvals: 1,
        block_on_rejected_reviews: true,
        block_on_outdated_branch: true,
        ...change,
      })),
    });
    const policy = await resolveDeliveryMergePolicy(env(), client, link);
    await expect(assertProtectedSourceBranch(client, link, policy)).rejects.toThrow();
  });

  it("accepts only explicit empty or null status contexts", async () => {
    const retired = fakeClient({
      getBranchProtection: vi.fn(async () => ({
        branch_name: "main",
        enable_push: false,
        enable_force_push: false,
        enable_status_check: false,
        status_check_contexts: null,
        enable_push_whitelist: false,
        enable_force_push_allowlist: false,
        enable_bypass_allowlist: false,
        required_approvals: 1,
        block_on_outdated_branch: true,
      })),
    });
    const policy = await resolveDeliveryMergePolicy(env(), retired, link);
    await expect(assertProtectedSourceBranch(retired, link, policy)).resolves.toMatchObject({
      defaultBranchSha: "b".repeat(40),
    });

    const missing = fakeClient({
      getBranchProtection: vi.fn(async () => ({
        branch_name: "main",
        enable_push: false,
        enable_force_push: false,
        enable_status_check: false,
        enable_push_whitelist: false,
        enable_force_push_allowlist: false,
        enable_bypass_allowlist: false,
        required_approvals: 1,
        block_on_outdated_branch: true,
      })),
    });
    const missingPolicy = await resolveDeliveryMergePolicy(env(), missing, link);
    await expect(assertProtectedSourceBranch(missing, link, missingPolicy)).rejects.toMatchObject({ code: "GITEA_PROTECTION_DRIFT" });
  });

  it("requires exact current PR head, current base, and a current-head approval", async () => {
    const client = fakeClient();
    const policy = await resolveDeliveryMergePolicy(env(), client, link);
    await expect(assertProtectedSourcePullRequest(client, link, 7, "a".repeat(40), policy, "projectbrain/change")).resolves.toBeDefined();
    const stale = fakeClient({
      listPullRequestReviews: vi.fn(async () => [{
        id: 9,
        state: "APPROVED",
        commit_id: "c".repeat(40),
        user: { login: "reviewer" },
        submitted_at: "2026-01-01T00:00:00Z",
      }]),
    });
    const stalePolicy = await resolveDeliveryMergePolicy(env(), stale, link);
    await expect(assertProtectedSourcePullRequest(stale, link, 7, "a".repeat(40), stalePolicy, "projectbrain/change")).rejects.toThrow();
  });

  it("denies outdated branches and blocks outstanding change requests", async () => {
    const outdated = fakeClient({ compareCommits: vi.fn(async () => ({ total_commits: 1 })) });
    const outdatedPolicy = await resolveDeliveryMergePolicy(env(), outdated, link);
    await expect(assertProtectedSourcePullRequest(outdated, link, 7, "a".repeat(40), outdatedPolicy, "projectbrain/change")).rejects.toMatchObject({ code: "GITEA_BRANCH_OUTDATED" });

    const rejected = fakeClient({
      listPullRequestReviews: vi.fn(async () => [{
        id: 9,
        state: "REQUEST_CHANGES",
        commit_id: "a".repeat(40),
        user: { login: "reviewer" },
        submitted_at: "2026-01-01T00:00:00Z",
      }]),
    });
    const rejectedPolicy = await resolveDeliveryMergePolicy(env(), rejected, link);
    await expect(assertProtectedSourcePullRequest(rejected, link, 7, "a".repeat(40), rejectedPolicy, "projectbrain/change")).rejects.toMatchObject({ code: "GITEA_BLOCKING_REVIEW" });
  });

  it("rejects noncanonical SHA lengths even when the PR and review agree", async () => {
    const noncanonicalSha = "a".repeat(41);
    const client = fakeClient({
      getPullRequest: vi.fn(async () => ({
        id: 1, number: 7, title: "Change", state: "open", html_url: "https://gitea.example/Jens/Phoenix/pulls/7",
        merged: false, mergeable: true, draft: false, created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z",
        head: { ref: "projectbrain/change", sha: noncanonicalSha }, base: { ref: "main", sha: "b".repeat(40) },
      })),
      listPullRequestReviews: vi.fn(async () => [{
        id: 9, state: "APPROVED", commit_id: noncanonicalSha, user: { login: "reviewer" }, submitted_at: "2026-01-01T00:00:00Z",
      }]),
    });
    const policy = await resolveDeliveryMergePolicy(env(), client, link);
    await expect(assertProtectedSourcePullRequest(client, link, 7, noncanonicalSha, policy, "projectbrain/change")).rejects.toMatchObject({ code: "GITEA_TARGET_INVALID" });
  });

  it.each(["not-a-date", "UNKNOWN_REVIEW_STATE"])("rejects malformed or unknown review data: %s", async (change) => {
    const client = fakeClient({
      listPullRequestReviews: vi.fn(async () => [{
        id: 9,
        state: change === "UNKNOWN_REVIEW_STATE" ? change : "APPROVED",
        commit_id: "a".repeat(40),
        user: { login: "reviewer" },
        submitted_at: change === "not-a-date" ? change : "2026-01-01T00:00:00Z",
      }]),
    });
    const policy = await resolveDeliveryMergePolicy(env(), client, link);
    await expect(assertProtectedSourcePullRequest(client, link, 7, "a".repeat(40), policy, "projectbrain/change")).rejects.toMatchObject({ code: "GITEA_REVIEW_INVALID" });
  });
});
