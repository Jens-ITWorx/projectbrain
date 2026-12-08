import { describe, expect, it } from "vitest";
import tailwindConfig from "../../../tailwind.config";

describe("route motion accessibility", () => {
  it("keeps page-entry motion from fading text opacity", () => {
    const keyframes = tailwindConfig.theme?.extend?.keyframes as Record<string, Record<string, Record<string, string>>> | undefined;
    const fadeIn = keyframes?.["fade-in"];

    expect(fadeIn).toBeDefined();
    expect(fadeIn?.from).not.toHaveProperty("opacity");
    expect(fadeIn?.to).not.toHaveProperty("opacity");
  });
});
