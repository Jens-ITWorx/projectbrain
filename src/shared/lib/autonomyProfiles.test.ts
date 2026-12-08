import { describe, expect, it } from "vitest";
import { autonomyProfileSettings } from "@projectbrain/contracts";
import { autonomyProfileDefinitions, autonomyProfileOrder } from "./autonomyProfiles";

describe("autonomy profiles", () => {
  it("exposes four understandable presets while keeping custom advanced", () => {
    expect(autonomyProfileOrder).toEqual(["conservative", "normal", "autonomous", "custom"]);
    expect(autonomyProfileDefinitions.conservative.settings?.maxWorkItemsPerRun).toBeLessThan(autonomyProfileDefinitions.autonomous.settings?.maxWorkItemsPerRun ?? 0);
    expect(autonomyProfileDefinitions.custom.settings).toBeUndefined();
    expect(autonomyProfileDefinitions.normal.settings).toEqual(autonomyProfileSettings.normal);
  });
});
