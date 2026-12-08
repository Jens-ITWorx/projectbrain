import { describe, expect, it } from "vitest";
import { getUserFacingError } from "./userFacingError";

describe("getUserFacingError", () => {
  it("replaces raw endpoint messages with actionable copy", () => {
    expect(getUserFacingError(new Error("Method GET is not supported for this endpoint."), "Mislukt"))
      .toContain("huidige modus");
    expect(getUserFacingError(new Error("Not Found"), "Mislukt"))
      .not.toContain("Not Found");
  });

  it("keeps useful domain messages and uses the fallback for empty errors", () => {
    expect(getUserFacingError(new Error("Gitea is niet geconfigureerd."), "Mislukt"))
      .toBe("Gitea is niet geconfigureerd.");
    expect(getUserFacingError(undefined, "Mislukt")).toBe("Mislukt");
  });
});
