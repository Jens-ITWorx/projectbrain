import { describe, expect, it, vi } from "vitest";
import { resetApplicationScroll } from "./scrollReset";

describe("application scroll reset", () => {
  it("resets both the app scroller and viewport before moving focus", () => {
    const calls: string[] = [];
    const main = {
      scrollTo: vi.fn(() => calls.push("main-scroll")),
      focus: vi.fn(() => calls.push("main-focus")),
    };
    const viewport = {
      scrollTo: vi.fn(() => calls.push("viewport-scroll")),
    };

    resetApplicationScroll(main, viewport);

    expect(main.scrollTo).toHaveBeenCalledWith({ top: 0, left: 0, behavior: "auto" });
    expect(viewport.scrollTo).toHaveBeenCalledWith({ top: 0, left: 0, behavior: "auto" });
    expect(main.focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(calls).toEqual(["main-scroll", "viewport-scroll", "main-focus"]);
  });

  it("still resets the viewport before the layout scroller exists", () => {
    const viewport = { scrollTo: vi.fn() };

    resetApplicationScroll(undefined, viewport);

    expect(viewport.scrollTo).toHaveBeenCalledOnce();
  });
});
