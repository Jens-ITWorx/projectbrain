import { describe, expect, it } from "vitest";
import { buildEntraStartUrl } from "./authNavigation";

describe("Entra login navigation", () => {
  it("preserves a project deep link including query and hash", () => {
    expect(buildEntraStartUrl("/api/auth/entra/start", {
      pathname: "/projects/projectbrain/development",
      search: "?delivery=plan-7",
      hash: "#editor",
    })).toBe("/api/auth/entra/start?returnTo=%2Fprojects%2Fprojectbrain%2Fdevelopment%3Fdelivery%3Dplan-7%23editor");
  });

  it("appends to an existing start query", () => {
    expect(buildEntraStartUrl("/api/auth/entra/start?prompt=login", { pathname: "/projects", search: "", hash: "" }))
      .toBe("/api/auth/entra/start?prompt=login&returnTo=%2Fprojects");
  });
});
