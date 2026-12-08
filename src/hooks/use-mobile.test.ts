import { describe, expect, it } from "vitest";
import { FULL_SIDEBAR_BREAKPOINT, MOBILE_BREAKPOINT, isCompactSidebarViewport, isMobileViewport } from "./use-mobile";

describe("responsive shell breakpoint", () => {
  it("keeps the compact navigation through tablet widths", () => {
    expect(MOBILE_BREAKPOINT).toBe(1024);
    expect(isMobileViewport(767)).toBe(true);
    expect(isMobileViewport(1023)).toBe(true);
    expect(isMobileViewport(1024)).toBe(false);
    expect(FULL_SIDEBAR_BREAKPOINT).toBe(1280);
    expect(isCompactSidebarViewport(1024)).toBe(true);
    expect(isCompactSidebarViewport(1279)).toBe(true);
    expect(isCompactSidebarViewport(1280)).toBe(false);
  });
});
