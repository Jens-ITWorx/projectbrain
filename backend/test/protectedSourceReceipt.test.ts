import { beforeEach, describe, expect, it, vi } from "vitest";
import { DeliveryStatus, DeliveryValidationStatus } from "@prisma/client";

const state = vi.hoisted(() => {
  const tx = {
    deliveryRun: { findFirst: vi.fn() },
    deliveryValidation: { create: vi.fn() },
    outboxEvent: { create: vi.fn() },
  };
  return { tx, prisma: {
    project: { findFirst: vi.fn() }, deliveryPlan: { findFirst: vi.fn() },
    $transaction: vi.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
  } };
});

vi.mock("../src/db/prisma.js", () => ({ prisma: state.prisma }));

import { getFeatureDelivery, recordFeatureDeliverySourceReviewEvidence } from "../src/repositories/featureDeliveryRepository.js";

const receiptInput = () => ({
  owner: "Jens", repository: "Phoenix", repositoryId: 42, policySha256: "b".repeat(64),
  branch: "projectbrain/change", defaultBranch: "main", baseSha: "d".repeat(40), pullRequestNumber: 12,
  headSha: "a".repeat(40), mergeCommitSha: "c".repeat(40), mergedAt: "2026-10-19T12:00:00.000Z", actor: "owner",
});

const mergedRun = () => ({
  id: "run-1", deliveryPlanId: "delivery-1", branch: "projectbrain/change", baseBranch: "main", headSha: "a".repeat(40),
  status: DeliveryStatus.merged, pullRequestNumber: 12, mergeCommitSha: "c".repeat(40), mergedAt: new Date("2026-10-19T12:00:00.000Z"),
  deliveryPlan: { id: "delivery-1", projectId: "project-1", status: DeliveryStatus.merged },
  repositoryLink: { owner: "Jens", repository: "Phoenix" }, validations: [],
});

beforeEach(() => {
  vi.clearAllMocks();
  state.tx.deliveryRun.findFirst.mockResolvedValue(mergedRun());
  state.tx.deliveryValidation.create.mockResolvedValue({});
  state.tx.outboxEvent.create.mockResolvedValue({});
  state.prisma.project.findFirst.mockResolvedValue({ id: "project-1", slug: "phoenix" });
});

describe("protected-source merge receipts", () => {
  it("persists a separate server-timestamped receipt bound to the reconciled merge", async () => {
    await recordFeatureDeliverySourceReviewEvidence(receiptInput());
    expect(state.tx.deliveryRun.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { pullRequestNumber: 12, repositoryLink: { owner: "Jens", repository: "Phoenix" } },
    }));
    const write = state.tx.deliveryValidation.create.mock.calls[0]?.[0].data;
    expect(write).toMatchObject({
      deliveryRunId: "run-1", command: "Protected source native review", provider: "protected_source",
      status: DeliveryValidationStatus.passed, headSha: "a".repeat(40),
    });
    const evidence = JSON.parse(write.summary);
    expect(evidence).toMatchObject({
      repositoryId: 42, policySha256: "b".repeat(64), pullRequestNumber: 12,
      headSha: "a".repeat(40), mergeCommitSha: "c".repeat(40),
    });
    expect(evidence.verifiedAt).toBeTruthy();
    expect(state.tx.outboxEvent.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ eventType: "delivery.source_review.verified" }),
    }));
  });

  it("refuses receipt binding to a different observed PR head", async () => {
    const run = mergedRun();
    run.headSha = "e".repeat(40);
    state.tx.deliveryRun.findFirst.mockResolvedValue(run);
    await expect(recordFeatureDeliverySourceReviewEvidence(receiptInput())).rejects.toThrow("FEATURE_DELIVERY_SOURCE_RECEIPT_BINDING_MISMATCH");
    expect(state.tx.deliveryValidation.create).not.toHaveBeenCalled();
  });

  it("treats an identical receipt replay as a no-op and rejects conflicting evidence", async () => {
    const input = receiptInput();
    const evidence = {
      provider: "protected_source", repositoryId: input.repositoryId, policySha256: input.policySha256,
      branch: input.branch, defaultBranch: input.defaultBranch, baseSha: input.baseSha,
      pullRequestNumber: input.pullRequestNumber, headSha: input.headSha, mergeCommitSha: input.mergeCommitSha,
      mergedAt: input.mergedAt, verifiedAt: "2026-10-19T12:00:01.000Z",
    };
    const run = mergedRun();
    run.validations = [{ command: "Protected source native review", provider: "protected_source", headSha: input.headSha, summary: JSON.stringify(evidence) }];
    state.tx.deliveryRun.findFirst.mockResolvedValue(run);
    await recordFeatureDeliverySourceReviewEvidence(input);
    expect(state.tx.deliveryValidation.create).not.toHaveBeenCalled();

    state.tx.deliveryRun.findFirst.mockResolvedValue({ ...run, validations: [{ ...run.validations[0], summary: JSON.stringify({ ...evidence, policySha256: "f".repeat(64) }) }] });
    await expect(recordFeatureDeliverySourceReviewEvidence(input)).rejects.toThrow("FEATURE_DELIVERY_SOURCE_RECEIPT_CONFLICT");
    expect(state.tx.deliveryValidation.create).not.toHaveBeenCalled();
  });

  it("projects only a stored receipt bound to the row timestamp, branch, base, PR, head and merge", async () => {
    const input = receiptInput();
    const evidence = {
      provider: "protected_source", repositoryId: input.repositoryId, policySha256: input.policySha256,
      branch: input.branch, defaultBranch: input.defaultBranch, baseSha: input.baseSha,
      pullRequestNumber: input.pullRequestNumber, headSha: input.headSha, mergeCommitSha: input.mergeCommitSha,
      mergedAt: input.mergedAt, verifiedAt: "2026-10-19T12:00:01.000Z",
    };
    const run = {
      ...mergedRun(), changes: [],
      validations: [
        { id: "receipt", command: "Protected source native review", provider: "protected_source", status: DeliveryValidationStatus.passed,
          headSha: input.headSha, summary: JSON.stringify(evidence), verifiedAt: new Date(evidence.verifiedAt), createdAt: new Date(evidence.verifiedAt) },
        { id: "local", command: "Local test", provider: null, status: DeliveryValidationStatus.passed,
          headSha: input.headSha, summary: "passed", verifiedAt: null, createdAt: new Date(evidence.verifiedAt) },
      ],
    };
    const row = {
      id: "delivery-1", slug: "delivery-1", projectId: "project-1", initiativeId: null, title: "Delivery", intent: "Fix",
      priority: "normal", problem: "Bug", desiredOutcome: "Fixed", usersJson: [], goalsJson: ["fix"], nonGoalsJson: [],
      acceptanceCriteriaJson: ["works"], implementationPlanJson: ["change"], risksJson: [], validationCommandsJson: ["Local test"],
      status: DeliveryStatus.merged, approvalState: "approved", approvedAt: new Date(), approvedBy: "owner", reviewFeedback: null,
      version: 1, createdBy: "owner", updatedBy: "owner", createdAt: new Date(), updatedAt: new Date(), initiative: null, runs: [run],
    };
    state.prisma.deliveryPlan.findFirst.mockResolvedValue(row);
    const valid = await getFeatureDelivery("phoenix", "delivery-1");
    expect(valid.spec.sourceReviewEvidence).toEqual(evidence);
    expect(valid.spec.validationResults).toEqual([expect.objectContaining({ command: "Local test", provider: null })]);

    state.prisma.deliveryPlan.findFirst.mockResolvedValue({
      ...row,
      runs: [{ ...run, validations: [
        { ...run.validations[0], summary: JSON.stringify({ ...evidence, branch: "other" }) }, run.validations[1],
      ] }],
    });
    expect((await getFeatureDelivery("phoenix", "delivery-1")).spec.sourceReviewEvidence).toBeUndefined();
    state.prisma.deliveryPlan.findFirst.mockResolvedValue({
      ...row,
      runs: [{ ...run, validations: [{ ...run.validations[0], verifiedAt: null }, run.validations[1] ] }],
    });
    expect((await getFeatureDelivery("phoenix", "delivery-1")).spec.sourceReviewEvidence).toBeUndefined();
  });
});
