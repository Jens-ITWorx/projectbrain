import { describe, expect, it } from "vitest";
import { deliveryApprovalAttention } from "../src/services/attention.js";

const at = new Date("2026-10-19T10:00:00.000Z");

describe("delivery approval attention links", () => {
  it("links to the initiative route identifier used by the delivery detail endpoint", () => {
    const item = deliveryApprovalAttention("project-1", { id: "delivery-1", title: "Build feature", updatedAt: at, initiative: { id: "internal-uuid", slug: "public-task-id", projectId: "project-1", deletedAt: null } });
    expect(item.route).toBe("/projects/project-1/initiatives/public-task-id");
    expect(item.actionable).toBeUndefined();
  });

  it("keeps an initiative from another project from becoming an approval link", () => {
    const item = deliveryApprovalAttention("project-1", { id: "delivery-1", title: "Build feature", updatedAt: at, initiative: { id: "internal-uuid", slug: "other-task", projectId: "project-2", deletedAt: null } });
    expect(item.title).toBe("Gekoppelde opdracht ontbreekt");
    expect(item.actionable).toBe(false);
    expect(item.actions).toEqual([]);
  });

  it("shows missing or deleted initiatives without an Open action", () => {
    for (const initiative of [null, { id: "deleted", slug: "deleted-task", projectId: "project-1", deletedAt: at }]) {
      const item = deliveryApprovalAttention("project-1", { id: "delivery-1", title: "Build feature", updatedAt: at, initiative });
      expect(item.title).toBe("Gekoppelde opdracht ontbreekt");
      expect(item.actionable).toBe(false);
      expect(item.route).toBe("/projects/project-1/attention");
    }
  });
});
