import { describe, expect, it } from "vitest";
import { deliveryApprovalAttention, workItemRoute } from "../src/services/attention.js";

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

  it("uses the public project id that the pages can find", () => {
    const item = deliveryApprovalAttention("cuid-project", { id: "delivery-1", title: "Build feature", updatedAt: at, initiative: { id: "internal", slug: "task", projectId: "cuid-project", deletedAt: null } }, "widefrog");
    expect(item.route).toBe("/projects/widefrog/initiatives/task");
  });

  it("never sends a work item back to the inbox it is listed in", () => {
    expect(workItemRoute("p", { source: "roadmap", sourceId: "db-1" }, "task")).toBe("/projects/p/initiatives/task");
    expect(workItemRoute("p", { source: "roadmap", sourceId: "db-1" })).toBe("/projects/p/auto");
    expect(workItemRoute("p", { source: "feature", sourceId: "db-2" }, "export")).toBe("/projects/p/features/export");
    expect(workItemRoute("p", { source: "finding", sourceId: "f-1" })).toBe("/projects/p/findings?finding=f-1");
    expect(workItemRoute("p", { source: "autonomy", sourceId: "a-1" })).toBe("/projects/p/auto");
  });
});
