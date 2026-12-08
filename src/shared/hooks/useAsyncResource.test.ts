import { describe, expect, it } from "vitest";
import { resolveAsyncResourceIdentity, resolveAsyncResourceSnapshot, retainResourceData } from "./useAsyncResource";

describe("async resource identity", () => {
  it("retains loaded data through a same-project refresh or refresh failure", () => {
    const state = { identity: "project-a", data: ["saved"], isLoading: false, error: undefined };
    expect(retainResourceData(state, "project-a", ["initial"])).toBe(state.data);
  });
  it("never retains another project's data while refreshing", () => {
    const state = { identity: "project-a", data: ["private-a"], isLoading: false, error: undefined };
    expect(retainResourceData(state, "project-b", undefined)).toBeUndefined();
    expect(retainResourceData(state, "project-b", ["initial-b"])).toEqual(["initial-b"]);
  });
  it("never exposes data or errors from the previous resource identity", () => {
    const stale = {
      identity: "project-a",
      data: [{ id: "initiative-a" }],
      isLoading: false,
      error: new Error("project-a failed"),
    };

    expect(resolveAsyncResourceSnapshot(stale, "project-b", true, undefined)).toEqual({
      data: undefined,
      isLoading: true,
      error: undefined,
    });
  });

  it("uses only the new identity's initial data while it loads", () => {
    const stale = {
      identity: "project-a",
      data: ["old"],
      isLoading: false,
      error: undefined,
    };

    expect(resolveAsyncResourceSnapshot(stale, "project-b", true, ["new-local"])).toEqual({
      data: ["new-local"],
      isLoading: true,
      error: undefined,
    });
  });

  it("keeps an explicit resource identity stable when loader closures are recreated", () => {
    const firstLoader = () => ({ id: "initiative-a" });
    const secondLoader = () => ({ id: "initiative-a" });

    expect(resolveAsyncResourceIdentity(firstLoader, "initiative:project-a:initiative-a"))
      .toBe(resolveAsyncResourceIdentity(secondLoader, "initiative:project-a:initiative-a"));
    expect(resolveAsyncResourceIdentity(firstLoader, undefined)).not.toBe(resolveAsyncResourceIdentity(secondLoader, undefined));
  });

  it("keeps loaded data when only a fresh initial-data object is supplied for the same identity", () => {
    const loaded = { id: "initiative-a", title: "Loaded" };
    const state = {
      identity: "initiative:project-a:initiative-a",
      data: loaded,
      isLoading: false,
      error: undefined,
    };

    expect(resolveAsyncResourceSnapshot(
      state,
      "initiative:project-a:initiative-a",
      true,
      { id: "initiative-a", title: "Fresh local clone" },
    )).toEqual({ data: loaded, isLoading: false, error: undefined });
  });
});
