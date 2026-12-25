import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { loadEnv } from "../src/config/env.js";
import { prisma } from "../src/db/prisma.js";
import { createProject } from "../src/repositories/projectsRepository.js";
import { reconcilePortfolioRepositories, refreshPortfolioCatalog } from "../src/services/portfolioControlPlane.js";
import { PROJECT_REPOSITORY_PROVISION_ACTION, provisionProjectRepository } from "../src/services/projectRepositoryProvisioning.js";
import { syncGitSources } from "../src/services/gitSourceSync.js";

const databaseUrl = process.env.TEST_DATABASE_URL;
if (databaseUrl) process.env.DATABASE_URL = databaseUrl;
const databaseDescribe = databaseUrl ? describe : describe.skip;
const owner = "ProjectBrainSyncProof";
const createdProjectSlugs: string[] = [];

const env = () => loadEnv({
  NODE_ENV: "test",
  LOG_LEVEL: "silent",
  DATABASE_URL: databaseUrl,
  PROJECTBRAIN_DATA_SOURCE: "database",
  PROJECTBRAIN_OWNER_USERNAME: "database-owner",
  PROJECTBRAIN_OWNER_PASSWORD: "database-owner-password-value",
  PROJECTBRAIN_AUTH_SECRET: "database-test-secret-with-at-least-thirty-two-characters",
  PROJECTBRAIN_GITEA_URL: "https://gitea.example.com",
  PROJECTBRAIN_GITEA_TOKEN: "database-gitea-token-with-twenty-characters",
  PROJECTBRAIN_AUTO_ONBOARD_REPOSITORIES: "true",
  PROJECTBRAIN_REPOSITORY_RECONCILE_SECONDS: "60",
});

const repositoryPayload = (name: string) => ({
  id: name.length * 100,
  name,
  full_name: `${owner}/${name}`,
  description: `Repository sync proof for ${name}`,
  private: true,
  archived: false,
  default_branch: "main",
  html_url: `https://gitea.example.com/${owner}/${name}`,
  updated_at: "2026-09-02T00:00:00Z",
  owner: { login: owner },
  permissions: { admin: true, push: true, pull: true },
});

const removeProofData = async () => {
  await prisma.portfolioRepository.deleteMany({ where: { owner } });
  if (createdProjectSlugs.length) await prisma.project.deleteMany({ where: { slug: { in: createdProjectSlugs } } });
};

databaseDescribe("bidirectional ProjectBrain and Gitea repository sync", () => {
  beforeAll(removeProofData);

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  afterAll(async () => {
    await removeProofData();
    await prisma.$disconnect();
  });

  it("provisions and links one initialized Gitea repository for a new ProjectBrain project", async () => {
    const slug = `pb-to-gitea-${Date.now().toString(36)}`;
    createdProjectSlugs.push(slug);
    await createProject({
      id: slug,
      name: "ProjectBrain to Gitea proof",
      description: "Verifies durable repository provisioning from a ProjectBrain project.",
      primaryGoal: "Create exactly one linked repository",
    });
    const remote = repositoryPayload(slug);
    let repositoryExists = false;
    const fetcher = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.endsWith("/api/v1/user")) return new Response(JSON.stringify({ id: 1, login: owner }), { status: 200, headers: { "content-type": "application/json" } });
      if (url.endsWith("/api/v1/user/repos") && init?.method === "POST") {
        repositoryExists = true;
        return new Response(JSON.stringify(remote), { status: 201, headers: { "content-type": "application/json" } });
      }
      if (url.endsWith(`/api/v1/repos/${owner}/${slug}`) && repositoryExists) return new Response(JSON.stringify(remote), { status: 200, headers: { "content-type": "application/json" } });
      return new Response(JSON.stringify({ message: "not found" }), { status: 404, headers: { "content-type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetcher);

    const first = await provisionProjectRepository(env(), slug, "database:provisioning-proof");
    const second = await provisionProjectRepository(env(), slug, "database:provisioning-proof");

    expect(first).toMatchObject({ status: "ready", created: true, repository: { fullName: `${owner}/${slug}`, isPrimary: true } });
    expect(second).toMatchObject({ status: "ready", created: false, repository: { fullName: `${owner}/${slug}` } });
    expect(fetcher.mock.calls.filter(([input, init]) => String(input).endsWith("/api/v1/user/repos") && init?.method === "POST")).toHaveLength(1);
    const project = await prisma.project.findUniqueOrThrow({ where: { slug } });
    expect(await prisma.giteaRepositoryLink.count({ where: { projectId: project.id } })).toBe(1);
    expect(await prisma.externalOperation.count({ where: { projectId: project.id, action: PROJECT_REPOSITORY_PROVISION_ACTION, status: "succeeded" } })).toBe(1);
    expect(await prisma.portfolioRepository.findUnique({ where: { owner_repository: { owner, repository: slug } } })).toMatchObject({ projectId: project.id, status: "onboarded" });
  }, 15_000);

  it("discovers a new Gitea repository and creates its linked ProjectBrain project", async () => {
    const name = `gitea-to-pb-${Date.now().toString(36)}`;
    createdProjectSlugs.push(name);
    const remote = repositoryPayload(name);
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.includes("/api/v1/user/repos")) {
        const page = new URL(url).searchParams.get("page");
        return new Response(JSON.stringify(page === "1" ? [remote] : []), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (url.endsWith(`/api/v1/repos/${owner}/${name}`)) return new Response(JSON.stringify(remote), { status: 200, headers: { "content-type": "application/json" } });
      return new Response(JSON.stringify({ message: "not found" }), { status: 404, headers: { "content-type": "application/json" } });
    }));

    const reconciliation = await reconcilePortfolioRepositories(env(), "database:discovery-proof", {
      dryRun: false,
      repositoryFullNames: [`${owner}/${name}`],
    });

    expect(reconciliation).toMatchObject({ candidateCount: 1, onboardedCount: 1, failedCount: 0 });
    const project = await prisma.project.findUniqueOrThrow({ where: { slug: name } });
    expect(await prisma.giteaRepositoryLink.findUnique({ where: { owner_repository: { owner, repository: name } } })).toMatchObject({ projectId: project.id, syncStatus: "ready" });
    expect(await prisma.portfolioRepository.findUnique({ where: { owner_repository: { owner, repository: name } } })).toMatchObject({ projectId: project.id, status: "onboarded" });
  }, 15_000);

  it("resumes an ambiguous create without issuing a duplicate repository mutation", async () => {
    const slug = `pb-retry-${Date.now().toString(36)}`;
    createdProjectSlugs.push(slug);
    await createProject({
      id: slug,
      name: "ProjectBrain repository retry proof",
      description: "Verifies that an uncertain Gitea create is resumed without a duplicate repository.",
      primaryGoal: "Resume one durable provisioning operation",
    });
    const remote = repositoryPayload(slug);
    let repositoryExists = false;
    const fetcher = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.endsWith("/api/v1/user")) return new Response(JSON.stringify({ id: 1, login: owner }), { status: 200, headers: { "content-type": "application/json" } });
      if (url.endsWith("/api/v1/user/repos") && init?.method === "POST") {
        repositoryExists = true;
        return new Response(JSON.stringify({ message: "upstream result unknown" }), { status: 503, headers: { "content-type": "application/json" } });
      }
      if (url.endsWith(`/api/v1/repos/${owner}/${slug}`) && repositoryExists) return new Response(JSON.stringify(remote), { status: 200, headers: { "content-type": "application/json" } });
      return new Response(JSON.stringify({ message: "not found" }), { status: 404, headers: { "content-type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetcher);

    await expect(provisionProjectRepository(env(), slug, "database:retry-proof")).rejects.toMatchObject({ status: 503, code: "GITEA_HTTP_503" });
    const resumed = await provisionProjectRepository(env(), slug, "database:retry-proof");

    expect(resumed).toMatchObject({ status: "ready", created: false, repository: { fullName: `${owner}/${slug}` } });
    expect(fetcher.mock.calls.filter(([input, init]) => String(input).endsWith("/api/v1/user/repos") && init?.method === "POST")).toHaveLength(1);
    const project = await prisma.project.findUniqueOrThrow({ where: { slug } });
    expect(await prisma.externalOperation.count({ where: { projectId: project.id, action: PROJECT_REPOSITORY_PROVISION_ACTION, status: "failed" } })).toBe(1);
    expect(await prisma.externalOperation.count({ where: { projectId: project.id, action: PROJECT_REPOSITORY_PROVISION_ACTION, status: "succeeded" } })).toBe(1);
    expect(await prisma.giteaRepositoryLink.count({ where: { projectId: project.id } })).toBe(1);
  }, 15_000);
  it("does not rewrite unchanged catalog rows and marks missing repositories unavailable by presence", async () => {
    const names = [`catalog-a-${Date.now().toString(36)}`, `catalog-b-${Date.now().toString(36)}`];
    const payload = (name: string, index: number) => ({ ...repositoryPayload(name), id: 900_000 + index });
    let inventory = names.map(payload);
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.includes("/api/v1/user/repos")) {
        const page = new URL(url).searchParams.get("page");
        return new Response(JSON.stringify(page === "1" ? inventory : []), { status: 200, headers: { "content-type": "application/json" } });
      }
      return new Response(JSON.stringify({ message: "not found" }), { status: 404, headers: { "content-type": "application/json" } });
    }));
    const rows = () => prisma.portfolioRepository.findMany({ where: { owner, repository: { in: names } }, orderBy: { repository: "asc" } });

    await refreshPortfolioCatalog(env());
    const first = await rows();
    expect(first.map((row) => row.status)).toEqual(["discovered", "discovered"]);

    await refreshPortfolioCatalog(env());
    const second = await rows();
    expect(second.map((row) => row.updatedAt.getTime())).toEqual(first.map((row) => row.updatedAt.getTime()));

    inventory = [payload(names[0]!, 0)];
    await refreshPortfolioCatalog(env());
    expect((await rows()).map((row) => row.status)).toEqual(["discovered", "unavailable"]);

    inventory = names.map(payload);
    await refreshPortfolioCatalog(env());
    expect((await rows()).map((row) => row.status)).toEqual(["discovered", "discovered"]);
  }, 15_000);
  it("skips unchanged git source syncs and never refetches or rewrites unchanged documents", async () => {
    const slug = `git-sources-${Date.now().toString(36)}`;
    const repo = `sources-${Date.now().toString(36)}`;
    createdProjectSlugs.push(slug);
    await createProject({ id: slug, name: "Git sources proof", description: "Verifies incremental git source sync.", primaryGoal: "Sync only changes" });
    const project = await prisma.project.findUniqueOrThrow({ where: { slug } });
    const link = await prisma.giteaRepositoryLink.create({ data: { projectId: project.id, owner, repository: repo, defaultBranch: "main", linkedBy: "database:git-source-proof", syncStatus: "ready" } });
    const files: Record<string, { sha: string; text: string }> = { "README.md": { sha: "a1", text: "# Readme" }, "AGENTS.md": { sha: "b1", text: "Agents" } };
    let head = "commit-1";
    const fileRequests: string[] = [];
    const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request) => {
      const url = new URL(String(input instanceof Request ? input.url : input));
      const base = `/api/v1/repos/${owner}/${repo}`;
      if (url.pathname === `${base}/branches/main`) return json({ name: "main", commit: { id: head } });
      if (url.pathname === `${base}/contents`) return json(Object.entries(files).map(([path, file]) => ({ type: "file", path, name: path, sha: file.sha, size: file.text.length, html_url: `https://gitea.example.com/${repo}/${path}` })));
      const path = decodeURIComponent(url.pathname.slice(`${base}/contents/`.length));
      if (files[path]) {
        fileRequests.push(path);
        return json({ type: "file", path, name: path, sha: files[path]!.sha, size: files[path]!.text.length, html_url: `https://gitea.example.com/${repo}/${path}`, content: Buffer.from(files[path]!.text).toString("base64") });
      }
      return new Response(JSON.stringify({ message: "not found" }), { status: 404, headers: { "content-type": "application/json" } });
    }));
    const rows = () => prisma.projectSource.findMany({ where: { repositoryLinkId: link.id }, orderBy: { path: "asc" } });

    expect(await syncGitSources(env(), { repositoryLinkId: link.id })).toMatchObject({ created: 2, updated: 0, errors: [] });
    expect(fileRequests).toHaveLength(2);
    const first = await rows();

    expect(await syncGitSources(env(), { repositoryLinkId: link.id })).toMatchObject({ created: 0, updated: 0, errors: [] });
    expect(fileRequests).toHaveLength(2);
    expect((await rows()).map((row) => row.updatedAt.getTime())).toEqual(first.map((row) => row.updatedAt.getTime()));

    head = "commit-2";
    files["README.md"] = { sha: "a2", text: "# Readme v2" };
    expect(await syncGitSources(env(), { repositoryLinkId: link.id })).toMatchObject({ created: 0, updated: 1, errors: [] });
    // Only the changed file is fetched; AGENTS.md is recognised from its directory sha.
    expect(fileRequests).toEqual(["README.md", "AGENTS.md", "README.md"]);
    const third = await rows();
    expect(third.map((row) => [row.path, row.content, row.commitSha, row.status])).toEqual([
      ["AGENTS.md", "Agents", "commit-2", "processed"],
      ["README.md", "# Readme v2", "commit-2", "processed"],
    ]);

    delete files["AGENTS.md"];
    head = "commit-3";
    expect(await syncGitSources(env(), { repositoryLinkId: link.id })).toMatchObject({ archived: 1, errors: [] });
    expect((await rows()).map((row) => [row.path, row.status])).toEqual([["AGENTS.md", "archived"], ["README.md", "processed"]]);
  }, 15_000);

  it("lists git sources with one tree request and coalesces concurrent syncs of the same repository", async () => {
    const slug = `git-tree-${Date.now().toString(36)}`;
    const repo = `tree-${Date.now().toString(36)}`;
    createdProjectSlugs.push(slug);
    await createProject({ id: slug, name: "Git tree proof", description: "Verifies tree-based git source sync.", primaryGoal: "One tree request" });
    const project = await prisma.project.findUniqueOrThrow({ where: { slug } });
    const link = await prisma.giteaRepositoryLink.create({ data: { projectId: project.id, owner, repository: repo, defaultBranch: "main", linkedBy: "database:git-tree-proof", syncStatus: "ready" } });
    const files: Record<string, { sha: string; text: string }> = { "README.md": { sha: "r1", text: "# Readme" }, "docs/adr/0001.md": { sha: "d1", text: "ADR" }, "src/index.ts": { sha: "s1", text: "code" } };
    let head = "tree-commit-1";
    const requests: string[] = [];
    const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request) => {
      const url = new URL(String(input instanceof Request ? input.url : input));
      const base = `/api/v1/repos/${owner}/${repo}`;
      requests.push(url.pathname.slice(base.length));
      if (url.pathname === `${base}/branches/main`) return json({ name: "main", commit: { id: head } });
      if (url.pathname === `${base}/git/trees/${head}`) return json({ sha: head, truncated: false, total_count: 4, tree: [
        { path: "README.md", type: "blob", sha: files["README.md"]!.sha, size: 8 },
        { path: "docs", type: "tree", sha: "t" },
        { path: "docs/adr/0001.md", type: "blob", sha: files["docs/adr/0001.md"]!.sha, size: 3 },
        { path: "src/index.ts", type: "blob", sha: "s1", size: 4 },
      ] });
      const path = decodeURIComponent(url.pathname.slice(`${base}/contents/`.length));
      if (files[path]) return json({ type: "file", path, name: path, sha: files[path]!.sha, size: files[path]!.text.length, html_url: `https://gitea.example.com/${repo}/${path}`, content: Buffer.from(files[path]!.text).toString("base64") });
      return new Response(JSON.stringify({ message: "not found" }), { status: 404, headers: { "content-type": "application/json" } });
    }));

    const [first, second] = await Promise.all([
      syncGitSources(env(), { repositoryLinkId: link.id }),
      syncGitSources(env(), { repositoryLinkId: link.id }),
    ]);
    expect(first).toMatchObject({ created: 2, errors: [] });
    expect(second).toEqual(first);
    // No per-directory walk; the coalesced follow-up pass sees an unchanged head.
    expect(requests.filter((path) => path === "/contents")).toHaveLength(0);
    expect(requests.filter((path) => path.startsWith("/git/trees/"))).toHaveLength(1);
    expect(requests.filter((path) => path.startsWith("/contents/")).sort()).toEqual(["/contents/README.md", "/contents/docs/adr/0001.md"]);
    expect((await prisma.projectSource.findMany({ where: { repositoryLinkId: link.id }, orderBy: { path: "asc" } })).map((row) => [row.path, row.commitSha])).toEqual([
      ["README.md", "tree-commit-1"],
      ["docs/adr/0001.md", "tree-commit-1"],
    ]);
  }, 15_000);
});
