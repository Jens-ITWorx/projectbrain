import { describe, expect, it, vi } from "vitest";
import { GiteaClient } from "../src/integrations/gitea/client.js";
import { clearWorkflowEventCache, loadActiveWorkflowEvents } from "../src/services/repositoryAnalysis.js";
import { selectGitSourcesFromTree } from "../src/services/gitSourceSync.js";
import { chooseNextAutonomyWork, rankAutonomyItems } from "../src/services/autonomyScheduler.js";
import { parseRoadmapMarkdown } from "../src/repositories/autonomyRepository.js";
import { analysisWorkerHeartbeatIsFresh, nextIdleSleepMs, registerInProcessAnalysisWorker, wakeAnalysisWorker } from "../src/services/analysisWorkerWake.js";
import { loadEnv } from "../src/config/env.js";

const baseEnv = {
  NODE_ENV: "test",
  PROJECTBRAIN_OWNER_USERNAME: "owner",
  PROJECTBRAIN_OWNER_PASSWORD: "correct-horse-battery-staple",
  PROJECTBRAIN_AUTH_SECRET: "test-secret-with-at-least-thirty-two-characters",
} satisfies NodeJS.ProcessEnv;

describe("analysis worker: embedded mode and idle behaviour", () => {
  it("wakes an embedded worker in-process instead of over HTTP", () => {
    const wake = vi.fn();
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    registerInProcessAnalysisWorker({ wake, isAlive: () => true });
    try {
      wakeAnalysisWorker({ NODE_ENV: "production", PROJECTBRAIN_ANALYSIS_WORKER_PORT: 4001, PROJECTBRAIN_ANALYSIS_WORKER_WAKE_URL: undefined });
      expect(wake).toHaveBeenCalledTimes(1);
      expect(fetchSpy).not.toHaveBeenCalled();
      // Readers in the same process trust the live worker, not an old row.
      expect(analysisWorkerHeartbeatIsFresh(new Date(Date.now() - 10 * 60_000))).toBe(true);
    } finally {
      registerInProcessAnalysisWorker(undefined);
      vi.unstubAllGlobals();
    }
  });

  it("backs idle polling off to a minute by default, independent of the 30 s heartbeat window", () => {
    const env = loadEnv({ ...baseEnv, DATABASE_URL: "postgresql://example.invalid/projectbrain", PROJECTBRAIN_DATA_SOURCE: "database" });
    expect(env.PROJECTBRAIN_ANALYSIS_IDLE_POLL_MAX_MS).toBe(60_000);
    expect(env.PROJECTBRAIN_ANALYSIS_WORKER_MODE).toBe("separate");
    let sleep = env.PROJECTBRAIN_ANALYSIS_POLL_MS / 2;
    for (let tick = 0; tick < 10; tick += 1) sleep = nextIdleSleepMs(sleep, env.PROJECTBRAIN_ANALYSIS_POLL_MS, env.PROJECTBRAIN_ANALYSIS_IDLE_POLL_MAX_MS);
    expect(sleep).toBe(60_000);
    const now = Date.now();
    expect(analysisWorkerHeartbeatIsFresh(new Date(now - 20_000), now)).toBe(true);
    expect(analysisWorkerHeartbeatIsFresh(new Date(now - 31_000), now)).toBe(false);
    expect(analysisWorkerHeartbeatIsFresh(undefined, now)).toBe(false);
  });

  it("refuses an embedded worker without a database", () => {
    expect(() => loadEnv({ ...baseEnv, PROJECTBRAIN_ANALYSIS_WORKER_MODE: "embedded" })).toThrow(/PROJECTBRAIN_ANALYSIS_WORKER_MODE=embedded/);
  });
});

describe("repository analysis reuses unchanged workflow files by content hash", () => {
  it("fetches a workflow file once per blob sha and again only when it changes", async () => {
    clearWorkflowEventCache();
    const client = new GiteaClient("https://gitea.example", "fixture-token");
    const text = "on:\n  push:\n  pull_request:\n";
    const getContents = vi.spyOn(client, "getContents").mockResolvedValue({ type: "file", name: "ci.yml", path: ".gitea/workflows/ci.yml", sha: "s", size: text.length, encoding: "base64", content: Buffer.from(text).toString("base64") });
    const listing = (sha: string) => [{ type: "file" as const, name: "ci.yml", path: ".gitea/workflows/ci.yml", sha, size: text.length }];

    const first = await loadActiveWorkflowEvents(client, "Acme", "Repo", "main", listing("blob-1"));
    const second = await loadActiveWorkflowEvents(client, "Acme", "Other", "main", listing("blob-1"));
    expect(getContents).toHaveBeenCalledTimes(1);
    expect([...first!.get("ci.yml")!]).toEqual(["push", "pull_request"]);
    expect(second!.get("ci.yml")).toBe(first!.get("ci.yml"));

    await loadActiveWorkflowEvents(client, "Acme", "Repo", "main", listing("blob-2"));
    expect(getContents).toHaveBeenCalledTimes(2);
  });

  it("does not cache a workflow file that could not be read", async () => {
    clearWorkflowEventCache();
    const client = new GiteaClient("https://gitea.example", "fixture-token");
    const getContents = vi.spyOn(client, "getContents").mockRejectedValue(new Error("boom"));
    const listing = [{ type: "file" as const, name: "ci.yml", path: ".gitea/workflows/ci.yml", sha: "blob-x", size: 1 }];
    await loadActiveWorkflowEvents(client, "Acme", "Repo", "main", listing);
    await loadActiveWorkflowEvents(client, "Acme", "Repo", "main", listing);
    expect(getContents).toHaveBeenCalledTimes(2);
  });
});

describe("git source sync selects sources from one tree listing", () => {
  const blob = (path: string, size = 10) => ({ path, type: "blob" as const, sha: `sha-${path}`, size });

  it("applies the walk's rules: root files, documentation trees, blocked and secret paths", () => {
    const { selected } = selectGitSourcesFromTree([
      blob("README.md"),
      blob("index.ts"),
      blob(".env"),
      blob("docs/guide.md"),
      blob("docs/adr/0001.md"),
      blob("docs/plan/backlog.json"),
      blob("docs/image.png"),
      blob("packages/api/docs/notes.md"),
      blob("packages/docs/notes.md"),
      blob("node_modules/docs/readme.md"),
      blob("docs/secrets/token.md"),
      blob("a/docs/b/c/d/e.md"),
      blob("docs/a/b/c/d/e/too-deep.md"),
      { path: "docs", type: "tree" as const, sha: "tree" },
    ]);
    expect(selected.map((entry) => entry.path)).toEqual([
      "README.md",
      "docs/guide.md",
      "docs/adr/0001.md",
      "docs/plan/backlog.json",
      "packages/docs/notes.md",
      "a/docs/b/c/d/e.md",
    ]);
  });

  it("keeps the file and byte budgets and counts oversized sources as skipped", () => {
    const { selected, skipped } = selectGitSourcesFromTree([blob("README.md", 200_000), ...Array.from({ length: 70 }, (_, index) => blob(`docs/${String(index).padStart(2, "0")}.md`))]);
    expect(skipped).toBe(1);
    expect(selected).toHaveLength(60);
  });
});

describe("autonomy scheduler index", () => {
  it("ranks a long dependency chain without quadratic rescans and keeps the downstream counts", () => {
    const size = 1_500;
    const roadmap = parseRoadmapMarkdown(`## Delivery\n${Array.from({ length: size }, (_, index) => `- [ ] Item ${index}`).join("\n")}`);
    const items = roadmap.phases[0]!.items;
    items.forEach((item, index) => { if (index > 0) item.dependsOn = [items[index - 1]!.id]; });
    const started = performance.now();
    const ranked = rankAutonomyItems(items);
    const chosen = chooseNextAutonomyWork(roadmap.phases, 0);
    expect(performance.now() - started).toBeLessThan(1_000);
    expect(ranked).toHaveLength(1);
    expect(chosen?.item.id).toBe(items[0]!.id);
    expect(chosen?.downstreamCount).toBe(size - 1);
  });
});
