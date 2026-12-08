import { describe, expect, it } from "vitest";
import type { SearchResult } from "@/shared/lib/projectSearch";
import { getCommandResultKey, rankCommandResults, rankNavigationItems } from "./commandMenuSearch";

const result = (id: string, label: string, description = ""): SearchResult => ({
  id,
  label,
  description,
  projectId: "widefrog",
  route: `/projects/widefrog/history?entry=${id}`,
  type: "documentation",
});

const navigationItem = (label: string, path: string, description = "", searchTerms = "", shortLabel = "") => ({
  label,
  path,
  description,
  searchTerms,
  shortLabel,
  workflow: "System",
});

describe("command menu result ranking", () => {
  it("filters the complete collection before applying the result limit", () => {
    const results = Array.from({ length: 20 }, (_, index) => result(`noise-${index}`, `Ander resultaat ${index}`));
    results.push(result("target", "Release bewijs"));

    expect(rankCommandResults(results, "release bewijs", 12).map((item) => item.id)).toEqual(["target"]);
  });

  it("ranks an exact label before matches in descriptions", () => {
    const results = [
      result("description", "Historiek", "Release bewijs terugvinden"),
      result("exact", "Release bewijs"),
    ];

    expect(rankCommandResults(results, "release bewijs", 12).map((item) => item.id))
      .toEqual(["exact", "description"]);
  });

  it("removes duplicates and honors keys already shown in another group", () => {
    const duplicate = result("duplicate", "Release bewijs");
    const other = result("other", "Release bewijs");
    other.route = duplicate.route;
    const excluded = new Set([getCommandResultKey(duplicate)]);

    expect(rankCommandResults([duplicate, duplicate, other], "release", 12, excluded)).toEqual([]);
  });

  it("ranks navigation by label relevance instead of alphabetical order", () => {
    const items = [
      navigationItem("Architectuur", "/architecture", "Technische repositorystructuur", "repo"),
      navigationItem("Repository", "/develop", "Bestanden, branches en pull requests", "repo"),
      navigationItem("Repositoryanalyses", "/analysis", "Analysejobs en resultaten", "repo scan"),
    ];

    expect(rankNavigationItems(items, "repository", 8).map((item) => item.label))
      .toEqual(["Repository", "Repositoryanalyses", "Architectuur"]);
  });

  it("matches navigation aliases and diacritics consistently", () => {
    const items = [
      navigationItem("Extra bronnen", "/sources", "Aanvullend materiaal", "Source Library bronmateriaal"),
      navigationItem("Uitvoeringsprofielen", "/skills", "Technische profielen", "skills Codex", "Profielen"),
    ];

    expect(rankNavigationItems(items, "bronmateriaal", 8).map((item) => item.path)).toEqual(["/sources"]);
    expect(rankNavigationItems(items, "profielen", 8).map((item) => item.path)).toEqual(["/skills"]);
  });
});
