import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppEnv } from "../src/config/env.js";
import { GiteaApiError, type GiteaClient } from "../src/integrations/gitea/client.js";
import type { LinkedRepository } from "../src/integrations/gitea/service.js";
import type { GiteaPullRequest } from "../src/integrations/gitea/types.js";
import type { FeatureDeliveryDto } from "../src/repositories/featureDeliveryRepository.js";
const mocks = vi.hoisted(() => ({
  policy: vi.fn(), delivery: vi.fn(), client: vi.fn(), primaryLink: vi.fn(), project: vi.fn(), state: vi.fn(),
  saveState: vi.fn(), appendEvent: vi.fn(), createEvent: vi.fn(), completionEvidence: vi.fn(), projectCompletion: vi.fn(),
  repositoryById: vi.fn(),
}));
vi.mock("../src/integrations/gitea/mergePolicy.js", () => ({ resolveDeliveryMergePolicy: mocks.policy }));
vi.mock("../src/repositories/featureDeliveryRepository.js", () => ({ getFeatureDelivery: mocks.delivery }));
vi.mock("../src/integrations/gitea/service.js", () => ({ getGiteaClient: mocks.client, getLinkedRepository: mocks.primaryLink }));
vi.mock("../src/db/prisma.js", () => ({ prisma: { giteaRepositoryLink: { findFirst: mocks.repositoryById } } }));
vi.mock("../src/repositories/autonomyRepository.js", () => ({
  appendAutonomyEvent: mocks.appendEvent, createAutonomyEvent: mocks.createEvent, getAutonomyProject: mocks.project,
  getAutonomyState: mocks.state, hasGiteaAutonomyCompletionEvidence: mocks.completionEvidence, saveAutonomyState: mocks.saveState,
}));
vi.mock("../src/services/projectCompletion.js", () => ({ evaluateProjectCompletion: mocks.projectCompletion }));
vi.mock("../src/services/autonomyWork.js", () => ({ isAutonomyItemInExecutionScope: () => true }));
import { readAutonomyMergeEvidence } from "../src/services/giteaAutonomyExecution.js";
import { reconcileGiteaAutonomyExecution } from "../src/services/giteaAutonomyExecution.js";
const head = "a".repeat(40), merged = "c".repeat(40), hash = "b".repeat(64);
const branch = "projectbrain/auto/item-1";
const link = { id: "link-1", projectId: "project-1", owner: "Jens", repository: "Phoenix", defaultBranch: "main", accessMode: "read_write" } as LinkedRepository;
const item = { id: "item-1", deliveryId: "delivery-1" };
const pull = () => ({ number: 7, merged: true, head: { ref: branch, sha: head }, base: { ref: "main" }, merge_commit_sha: merged }) as GiteaPullRequest;
const pullFromDeletedBranch = () => ({
  ...pull(),
  merged_at: receipt().mergedAt,
  head: { ...pull().head, ref: "refs/pull/7/head", label: branch, repo: { id: 72 } },
  base: { ...pull().base, repo: { id: 72 } },
});
const receipt = () => ({ provider: "protected_source" as const, repositoryId: 72, policySha256: hash, branch, defaultBranch: "main", baseSha: "d".repeat(40), pullRequestNumber: 7, headSha: head, mergeCommitSha: merged, mergedAt: "2026-10-19T12:00:00Z", verifiedAt: "2026-10-19T12:00:01Z" });
const delivery = () => ({ spec: { status: "merged", headSha: head, repositoryId: "link-1", branch, baseBranch: "main", sourceReviewEvidence: receipt(), pullRequest: { number: 7, mergeCommitSha: merged, mergedAt: receipt().mergedAt } } }) as FeatureDeliveryDto;
const client = { listActionRuns: vi.fn(async () => ({ workflow_runs: [] })) } as unknown as GiteaClient;
beforeEach(() => {
  vi.clearAllMocks();
  mocks.policy.mockResolvedValue({ validationMode: "protected_source", repositoryId: 72, policySha256: hash });
  mocks.delivery.mockResolvedValue(delivery());
  mocks.appendEvent.mockImplementation((value: unknown) => value);
  mocks.createEvent.mockReturnValue({});
  mocks.completionEvidence.mockReturnValue(false);
  mocks.saveState.mockImplementation(async (_project: unknown, value: unknown) => value);
  mocks.projectCompletion.mockResolvedValue({ status: "incomplete" });
});
describe("protected-source Auto Mode Gitea reconciliation", () => {
  it("uses the actual source receipt without Actions reads or invented run IDs", async () => {
    const result = await readAutonomyMergeEvidence({} as AppEnv, client, link, item, pull());
    expect(result).toContain(`gitea:auto:source-review:${hash}`);
    expect(result).toContain(`gitea:auto:validation:protected_source:${hash}`);
    expect(client.listActionRuns).not.toHaveBeenCalled();
    expect(mocks.delivery).toHaveBeenCalledWith("project-1", "delivery-1");
  });
  it("accepts the exact persisted branch for an already-linked delivery", async () => {
    const persistedBranch = "projectbrain/reviewed/short-branch";
    const value = delivery();
    value.spec.branch = persistedBranch;
    value.spec.sourceReviewEvidence = { ...receipt(), branch: persistedBranch };
    mocks.delivery.mockResolvedValue(value);
    const persistedPull = { ...pull(), head: { ...pull().head, ref: persistedBranch } };

    const result = await readAutonomyMergeEvidence({} as AppEnv, client, link, item, persistedPull);

    expect(result).toContain(`gitea:auto:branch:${persistedBranch}`);
    expect(client.listActionRuns).not.toHaveBeenCalled();
  });
  it("accepts the native merged-PR alias only with a matching receipt and absent source branch", async () => {
    const aliasClient = {
      getBranch: vi.fn().mockRejectedValue(new GiteaApiError(404, "GITEA_NOT_FOUND", "not found")),
      listActionRuns: vi.fn(async () => ({ workflow_runs: [] })),
    } as unknown as GiteaClient;

    const result = await readAutonomyMergeEvidence({} as AppEnv, aliasClient, link, item, pullFromDeletedBranch());

    expect(result).toContain(`gitea:auto:branch:${branch}`);
    expect(aliasClient.getBranch).toHaveBeenCalledWith("Jens", "Phoenix", branch);
    expect(aliasClient.listActionRuns).not.toHaveBeenCalled();
  });
  it("matches the native zero-millisecond timestamp to the persisted ISO instant", async () => {
    const value = delivery();
    value.spec.sourceReviewEvidence!.mergedAt = "2026-10-19T12:00:00.000Z";
    value.spec.pullRequest!.mergedAt = "2026-10-19T12:00:00.000Z";
    mocks.delivery.mockResolvedValue(value);
    const aliasClient = {
      getBranch: vi.fn().mockRejectedValue(new GiteaApiError(404, "GITEA_NOT_FOUND", "not found")),
      listActionRuns: vi.fn(),
    } as unknown as GiteaClient;
    await expect(readAutonomyMergeEvidence({} as AppEnv, aliasClient, link, item, pullFromDeletedBranch()))
      .resolves.toContain(`gitea:auto:source-review:${hash}`);
    expect(aliasClient.listActionRuns).not.toHaveBeenCalled();
  });
  it.each(["2026-10-19T12:00:00.001Z", "invalid", undefined])(
    "denies a native merged timestamp that is different or invalid: %s", async (timestamp) => {
      const aliasClient = {
        getBranch: vi.fn().mockRejectedValue(new GiteaApiError(404, "GITEA_NOT_FOUND", "not found")),
        listActionRuns: vi.fn(),
      } as unknown as GiteaClient;
      await expect(readAutonomyMergeEvidence({} as AppEnv, aliasClient, link, item,
        { ...pullFromDeletedBranch(), merged_at: timestamp }))
        .rejects.toThrow("FEATURE_DELIVERY_SOURCE_RECEIPT_REQUIRED");
      expect(aliasClient.getBranch).not.toHaveBeenCalled();
      expect(aliasClient.listActionRuns).not.toHaveBeenCalled();
    },
  );
  it.each(["pr", "aliasPr", "label", "headRepository", "baseRepository", "head", "merge", "receipt", "missingReceipt"])(
    "rejects a deleted-branch PR alias with a %s mismatch",
    async (change) => {
      const value = delivery();
      const candidate = pullFromDeletedBranch();
      if (change === "pr") candidate.number = 8;
      if (change === "aliasPr") candidate.head.ref = "refs/pull/8/head";
      if (change === "label") candidate.head.label = "other-branch";
      if (change === "headRepository") candidate.head.repo.id = 73;
      if (change === "baseRepository") candidate.base.repo.id = 73;
      if (change === "head") candidate.head.sha = "e".repeat(40);
      if (change === "merge") candidate.merge_commit_sha = "f".repeat(40);
      if (change === "receipt") value.spec.sourceReviewEvidence = { ...receipt(), policySha256: "e".repeat(64) };
      if (change === "missingReceipt") value.spec.sourceReviewEvidence = undefined;
      mocks.delivery.mockResolvedValue(value);
      const aliasClient = {
        getBranch: vi.fn().mockRejectedValue(new GiteaApiError(404, "GITEA_NOT_FOUND", "not found")),
        listActionRuns: vi.fn(async () => ({ workflow_runs: [] })),
      } as unknown as GiteaClient;

      await expect(readAutonomyMergeEvidence({} as AppEnv, aliasClient, link, item, candidate)).rejects.toThrow("FEATURE_DELIVERY_SOURCE_RECEIPT_REQUIRED");
      expect(aliasClient.listActionRuns).not.toHaveBeenCalled();
    },
  );
  it("rejects the deleted-branch alias when the original branch still exists or absence is unconfirmed", async () => {
    for (const error of [undefined, new GiteaApiError(403, "GITEA_FORBIDDEN", "forbidden"), new GiteaApiError(503, "GITEA_UNAVAILABLE", "unavailable")]) {
      const aliasClient = {
        getBranch: vi.fn(error ? async () => { throw error; } : async () => ({ name: branch })),
        listActionRuns: vi.fn(async () => ({ workflow_runs: [] })),
      } as unknown as GiteaClient;
      await expect(readAutonomyMergeEvidence({} as AppEnv, aliasClient, link, item, pullFromDeletedBranch())).rejects.toThrow();
      expect(aliasClient.listActionRuns).not.toHaveBeenCalled();
    }
  });
  it("does not accept the deleted-branch alias under legacy Actions policy", async () => {
    mocks.policy.mockResolvedValue({ validationMode: "ci_v1", repositoryId: 72, policySha256: hash });
    const aliasClient = {
      getBranch: vi.fn().mockRejectedValue(new GiteaApiError(404, "GITEA_NOT_FOUND", "not found")),
      listActionRuns: vi.fn(async () => ({ workflow_runs: [] })),
    } as unknown as GiteaClient;

    await expect(readAutonomyMergeEvidence({} as AppEnv, aliasClient, link, item, pullFromDeletedBranch()))
      .rejects.toThrow("FEATURE_DELIVERY_SOURCE_RECEIPT_REQUIRED");
    expect(aliasClient.getBranch).not.toHaveBeenCalled();
    expect(aliasClient.listActionRuns).not.toHaveBeenCalled();
  });
  it("reconciles a linked delivery from its stored branch and repository link", async () => {
    const persistedBranch = "projectbrain/reviewed/short-branch";
    const secondaryLink = { ...link, id: "link-2", owner: "Jens", repository: "Phoenix-Docs", fullName: "Jens/Phoenix-Docs", defaultBranch: "release" };
    const linkedDelivery = delivery();
    linkedDelivery.spec.repositoryId = "link-2";
    linkedDelivery.spec.branch = persistedBranch;
    linkedDelivery.spec.baseBranch = "release";
    linkedDelivery.spec.sourceReviewEvidence = { ...receipt(), repositoryId: 72, branch: persistedBranch, defaultBranch: "release" };
    mocks.delivery.mockResolvedValue(linkedDelivery);
    mocks.project.mockResolvedValue({ id: "project-1" });
    mocks.state.mockResolvedValue({
      enabled: true, status: "running", roadmap: { status: "active", currentPhaseIndex: 0, phases: [{ status: "active", items: [{ id: "item-1", deliveryId: "delivery-1", status: "pending" }] }] },
    });
    mocks.primaryLink.mockResolvedValue(link);
    mocks.repositoryById.mockResolvedValue({
      id: "link-2", projectId: "project-1", owner: secondaryLink.owner, repository: secondaryLink.repository,
      defaultBranch: "release", accessMode: "read_write", role: "docs", isPrimary: false, syncStatus: "ready",
      project: { slug: "phoenix", name: "Phoenix" },
    });
    const secondaryPull = { ...pull(), head: { ...pull().head, ref: persistedBranch }, base: { ref: "release" } };
    const reusedBranchPull = { ...secondaryPull, number: 8, merge_commit_sha: "f".repeat(40) };
    const clientWithLinkedRepo = {
      listPullRequests: vi.fn(async (_owner: string, repository: string) => repository === "Phoenix-Docs" ? [reusedBranchPull] : []),
      listBranches: vi.fn(async (_owner: string, repository: string) => repository === "Phoenix-Docs" ? [{ name: persistedBranch }] : []),
      getPullRequest: vi.fn(async (_owner: string, _repository: string, number: number) => number === 7 ? secondaryPull : reusedBranchPull),
      listActionRuns: vi.fn(async () => ({ workflow_runs: [] })),
    };
    mocks.client.mockReturnValue(clientWithLinkedRepo);

    const result = await reconcileGiteaAutonomyExecution({} as AppEnv, "project-1");

    expect(clientWithLinkedRepo.listPullRequests).toHaveBeenCalledWith("Jens", "Phoenix-Docs", "all");
    expect(clientWithLinkedRepo.getPullRequest).toHaveBeenCalledWith("Jens", "Phoenix-Docs", 7);
    expect(result.state.roadmap?.phases[0]?.items[0]?.status).toBe("completed");
    expect(clientWithLinkedRepo.listActionRuns).not.toHaveBeenCalled();
  });
  it("reconciles a linked merged PR through its exact native alias after the source branch is deleted", async () => {
    mocks.project.mockResolvedValue({ id: "project-1" });
    mocks.state.mockResolvedValue({
      enabled: true, status: "running", roadmap: { status: "active", currentPhaseIndex: 0, phases: [{ status: "active", items: [{ ...item, status: "pending" }] }] },
    });
    mocks.primaryLink.mockResolvedValue(link);
    const clientWithDeletedBranch = {
      listPullRequests: vi.fn(async () => []),
      listBranches: vi.fn(async () => []),
      getPullRequest: vi.fn(async () => pullFromDeletedBranch()),
      getBranch: vi.fn().mockRejectedValue(new GiteaApiError(404, "GITEA_NOT_FOUND", "not found")),
      listActionRuns: vi.fn(async () => ({ workflow_runs: [] })),
    };
    mocks.client.mockReturnValue(clientWithDeletedBranch);

    const result = await reconcileGiteaAutonomyExecution({} as AppEnv, "project-1");

    expect(clientWithDeletedBranch.getPullRequest).toHaveBeenCalledWith("Jens", "Phoenix", 7);
    expect(clientWithDeletedBranch.getBranch).toHaveBeenCalledWith("Jens", "Phoenix", branch);
    expect(result.state.roadmap?.phases[0]?.items[0]?.status).toBe("completed");
    expect(clientWithDeletedBranch.listActionRuns).not.toHaveBeenCalled();
  });
  it("keeps a missing linked delivery from aborting reconciliation of other items", async () => {
    const missingDeliveryError = new Error("FEATURE_DELIVERY_NOT_FOUND");
    mocks.delivery.mockImplementation(async (_project: string, id: string) => {
      if (id === "missing-delivery") throw missingDeliveryError;
      return delivery();
    });
    mocks.project.mockResolvedValue({ id: "project-1" });
    const secondBranch = "projectbrain/auto/item-2";
    const state = {
      enabled: true, status: "running", roadmap: { status: "active", currentPhaseIndex: 0, phases: [{ status: "active", items: [
        { id: "item-1", deliveryId: "missing-delivery", status: "pending" },
        { id: "item-2", status: "pending" },
      ] }] },
    };
    mocks.state.mockResolvedValue(state);
    mocks.primaryLink.mockResolvedValue(link);
    const missingOnlyClient = {
      listPullRequests: vi.fn(async () => []),
      listBranches: vi.fn(async () => [{ name: secondBranch }]),
      listActionRuns: vi.fn(async () => ({ workflow_runs: [] })),
    };
    mocks.client.mockReturnValue(missingOnlyClient);

    const result = await reconcileGiteaAutonomyExecution({} as AppEnv, "project-1");

    expect(result.state.roadmap?.phases[0]?.items[0]?.status).toBe("in_progress");
    expect(result.state.roadmap?.phases[0]?.items[1]?.status).toBe("in_progress");
  });
  it.each(["receipt", "head", "merge", "repository", "policy", "branch", "pr", "status"])("does not complete a %s mismatch", async (change) => {
    const value = delivery();
    if (change === "receipt") value.spec.sourceReviewEvidence = undefined;
    if (change === "head") value.spec.headSha = "e".repeat(40);
    if (change === "merge") value.spec.pullRequest!.mergeCommitSha = "e".repeat(40);
    if (change === "repository") value.spec.repositoryId = "other-link";
    if (change === "policy") value.spec.sourceReviewEvidence = { ...receipt(), policySha256: "e".repeat(64) };
    if (change === "branch") value.spec.branch = "projectbrain/auto/other";
    if (change === "pr") value.spec.pullRequest!.number = 9;
    if (change === "status") value.spec.status = "pull_request_open";
    mocks.delivery.mockResolvedValue(value);
    await expect(readAutonomyMergeEvidence({} as AppEnv, client, link, item, pull())).rejects.toThrow("FEATURE_DELIVERY_SOURCE_RECEIPT_REQUIRED");
    expect(client.listActionRuns).not.toHaveBeenCalled();
  });
  it("retains previously verified historical CI evidence without querying Actions", async () => {
    const value = delivery(); value.spec.sourceReviewEvidence = undefined;
    value.spec.validationEvidence = { provider: "gitea_actions", runId: 18885, runNumber: 18885, url: "https://forge.example/actions/18885", workflowPath: "historical.yml", headSha: head, conclusion: "success", verifiedAt: "2026-09-28T12:00:00Z" };
    mocks.delivery.mockResolvedValue(value);
    expect(await readAutonomyMergeEvidence({} as AppEnv, client, link, item, pull())).toContain("gitea:auto:validation:18885");
    expect(client.listActionRuns).not.toHaveBeenCalled();
  });
  it("never completes an unlinked software delivery or an open PR", async () => {
    await expect(readAutonomyMergeEvidence({} as AppEnv, client, link, { id: item.id }, pull())).rejects.toThrow("FEATURE_DELIVERY_SOURCE_RECEIPT_REQUIRED");
    await expect(readAutonomyMergeEvidence({} as AppEnv, client, link, item, { ...pull(), merged: false })).rejects.toThrow("FEATURE_DELIVERY_SOURCE_RECEIPT_REQUIRED");
    expect(client.listActionRuns).not.toHaveBeenCalled();
  });
  it("retains exact-head Actions validation only for operator-selected legacy CI", async () => {
    mocks.policy.mockResolvedValue({ validationMode: "ci_v1" });
    await expect(readAutonomyMergeEvidence({} as AppEnv, client, link, item, pull())).rejects.toThrow("FEATURE_DELIVERY_CI_NOT_SUCCESSFUL");
    expect(client.listActionRuns).toHaveBeenCalledTimes(1);
  });
});
