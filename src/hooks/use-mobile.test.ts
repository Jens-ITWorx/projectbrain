import { describe, expect, it } from "vitest";
import { MOBILE_BREAKPOINT, isMobileViewport } from "./use-mobile";

describe("responsive shell breakpoint", () => {
  it("keeps the compact navigation through tablet widths", () => {
    expect(MOBILE_BREAKPOINT).toBe(1024);
    expect(isMobileViewport(767)).toBe(true);
    expect(isMobileViewport(1023)).toBe(true);
    expect(isMobileViewport(1024)).toBe(false);
  });
});
