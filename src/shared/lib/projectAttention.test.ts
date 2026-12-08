import { describe, expect, it } from "vitest";
import type { Initiative, ReviewQueueItem } from "@/shared/lib/model";
import { getCurrentProjectHumanBlocker, getProjectAttentionSummary } from "@/shared/lib/projectAttention";

const initiative = (approvalState: string, status: Initiative["status"] = "proposed"): Initiative => ({
  id: `${approvalState}-${status}`,
  projectId: "projectbrain",
  title: "Decision",
  intent: "Decide",
  status,
  priority: "normal",
  approvalState,
  featureIds: [],
});

const review = (approvalState: string, reviewStatus?: string) => ({
  id: `${approvalState}-${reviewStatus ?? "fallback"}`,
  projectId: "projectbrain",
  type: "decision candidate",
  title: "Review",
  description: "Review this",
  priority: "normal",
  source: "test",
  confidence: 90,
  evidenceStrength: "strong",
  verificationState: "unverified",
  suggestedAction: "Review",
  availableActions: ["accept"],
  attribution: { createdBy: "chatgpt", approvalState },
  createdAt: "2026-09-01T00:00:00.000Z",
  ...(reviewStatus ? { reviewStatus } : {}),
}) as ReviewQueueItem & { reviewStatus?: string };

describe("project attention", () => {
  it("does not carry an Auto Mode human blocker across project changes", () => {
    const previousProject = { projectId: "project-a", state: { blocker: { kind: "human", reason: "Choose a recovery action" } } };
    expect(getCurrentProjectHumanBlocker(previousProject, "project-b")).toBeUndefined();
    expect(getCurrentProjectHumanBlocker(previousProject, "project-a")?.reason).toBe("Choose a recovery action");
  });

  it("contains only unresolved, actionable records", () => {
    const result = getProjectAttentionSummary({
      initiatives: [
        initiative("pending"),
        initiative("blocked", "active"),
        initiative("rejected"),
        initiative("approved", "proposed"),
      ],
      reviewItems: [
        review("pending"),
        review("approved", "accepted"),
        review("pending", "rejected"),
      ],
    });

    expect(result.total).toBe(3);
    expect(result.decisionItems).toHaveLength(1);
    expect(result.blockedItems).toHaveLength(1);
    expect(result.reviewItems).toHaveLength(1);
  });

  it("returns a real empty inbox after all records are resolved", () => {
    const result = getProjectAttentionSummary({
      initiatives: [initiative("approved"), initiative("rejected")],
      reviewItems: [review("approved", "accepted")],
    });

    expect(result.total).toBe(0);
  });

  it("deduplicates repeated records and review-backed initiatives", () => {
    const pendingReview = review("pending");
    const reviewBackedInitiative = { ...initiative("pending"), id: "review-backed", reviewItemId: pendingReview.id };
    const result = getProjectAttentionSummary({
      initiatives: [reviewBackedInitiative, reviewBackedInitiative],
      reviewItems: [pendingReview, pendingReview],
    });

    expect(result.total).toBe(1);
    expect(result.reviewItems).toHaveLength(1);
    expect(result.decisionItems).toHaveLength(0);
  });

  it("does not surface audit-only seed or smoke reviews as human attention", () => {
    const result = getProjectAttentionSummary({
      initiatives: [],
      reviewItems: [{ ...review("pending"), attentionRequired: false }],
    });

    expect(result.total).toBe(0);
    expect(result.reviewItems).toEqual([]);
  });
});
