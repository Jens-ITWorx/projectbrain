import { describe, expect, it } from "vitest";
import { valueLabel } from "./valueLabels";

describe("valueLabel", () => {
  it("shows fixed values in Dutch and keeps their capital", () => {
    expect(valueLabel("needs-review")).toBe("beoordeling nodig");
    expect(valueLabel("In Progress")).toBe("Bezig");
  });

  it("leaves names and unknown text alone", () => {
    expect(valueLabel("WideFrog")).toBe("WideFrog");
    expect(valueLabel("constructor")).toBe("constructor");
  });
});
