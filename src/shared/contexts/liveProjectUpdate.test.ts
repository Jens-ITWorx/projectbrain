import { describe, expect, it } from "vitest";
import { getUnsupportedLiveProjectChanges } from "./liveProjectUpdate";
import { mockProjects } from "@/shared/lib/mock-data";

describe("live project update contract", () => {
  it("allows only fields backed by the live project endpoint", () => {
    const current = structuredClone(mockProjects[0]!);
    const supported = { ...current, name: "Renamed project", description: "Updated description" };
    expect(getUnsupportedLiveProjectChanges(current, supported)).toEqual([]);
  });

  it("reports local-only source and repository mutations before optimistic state changes", () => {
    const current = structuredClone(mockProjects[0]!);
    const updated = {
      ...current,
      sourceLibrary: [...(current.sourceLibrary ?? []), { id: "unsupported-source" } as never],
      repoBlueprints: [...(current.repoBlueprints ?? []), { id: "unsupported-blueprint" } as never],
    };
    expect(getUnsupportedLiveProjectChanges(current, updated)).toEqual(expect.arrayContaining(["sourceLibrary", "repoBlueprints"]));
  });
});
