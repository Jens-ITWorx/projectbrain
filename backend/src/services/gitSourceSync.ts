import type { AppEnv } from "../config/env.js";
import { prisma } from "../db/prisma.js";
import { getGiteaClient } from "../integrations/gitea/service.js";
import type { GiteaContent } from "../integrations/gitea/types.js";

const MAX_FILES = 60;
const MAX_FILE_BYTES = 160_000;
const MAX_TOTAL_BYTES = 1_500_000;
const MAX_DEPTH = 5;
const SAFE_ROOT_FILES = new Set(["readme.md", "agents.md", "contributing.md", "architecture.md", "roadmap.md", "status.md", "handoff.md", "implementation-plan.md", "package.json", "pyproject.toml", "cargo.toml", "go.mod", "composer.json", "docker-compose.yml", "docker-compose.yaml"]);
const SAFE_DOC_EXTENSIONS = new Set([".md", ".mdx", ".txt", ".rst", ".adoc"]);
const SAFE_STRUCTURED_PLAN_NAMES = new Set(["backlog.json", "roadmap.json", "implementation-plan.json", "implementation_plan.json"]);
const BLOCKED_PARTS = /(^|\/)(\.git|node_modules|vendor|dist|build|coverage|\.next|secrets?|credentials?)(\/|$)/i;
const SECRET_NAME = /(^|\/)(\.env($|\.)|.*\.(pem|key|p12|pfx|jks|keystore)$|id_rsa)/i;

const extension = (path: string) => path.includes(".") ? `.${path.split(".").pop()!.toLowerCase()}` : "";
export const isSafeGitProjectSourcePath = (path: string) => {
  const normalized = path.replace(/\\/g, "/");
  if (BLOCKED_PARTS.test(normalized) || SECRET_NAME.test(normalized)) return false;
  const parts = normalized.split("/");
  if (parts.length === 1) return SAFE_ROOT_FILES.has(normalized.toLowerCase());
  const inDocumentationTree = /(^|\/)(docs?|documentation|adr|architecture|decisions)(\/|$)/i.test(normalized);
  if (!inDocumentationTree) return false;
  const fileName = parts.at(-1)?.toLowerCase() ?? "";
  return SAFE_DOC_EXTENSIONS.has(extension(normalized)) || SAFE_STRUCTURED_PLAN_NAMES.has(fileName);
};
const decode = (file: GiteaContent) => Buffer.from((file.content ?? "").replace(/\s/g, ""), "base64").toString("utf8");
const summary = (text: string) => text.replace(/[#>*_`[\]]/g, " ").replace(/\s+/g, " ").trim().slice(0, 240) || "Git-bron zonder tekstuele samenvatting.";

export type GitSourceSyncResult = { projects: number; repositories: number; created: number; updated: number; archived: number; skipped: number; errors: Array<{ repository: string; code: string }> };

export const syncGitSources = async (env: AppEnv, input: { projectId?: string; repositoryLinkId?: string } = {}): Promise<GitSourceSyncResult> => {
  const links = await prisma.giteaRepositoryLink.findMany({
    where: {
      ...(input.repositoryLinkId ? { id: input.repositoryLinkId } : {}),
      project: { deletedAt: null, ...(input.projectId ? { OR: [{ id: input.projectId }, { slug: input.projectId }] } : {}) },
    },
    select: { id: true, projectId: true, owner: true, repository: true, defaultBranch: true },
  });
  const client = getGiteaClient(env);
  const result: GitSourceSyncResult = { projects: new Set(links.map((link) => link.projectId)).size, repositories: links.length, created: 0, updated: 0, archived: 0, skipped: 0, errors: [] };
  for (const link of links) {
    const syncedAt = new Date();
    try {
      const branch = await client.getBranch(link.owner, link.repository, link.defaultBranch);
      const selected: GiteaContent[] = [];
      let totalBytes = 0;
      const walk = async (path = "", depth = 0): Promise<void> => {
        if (depth > MAX_DEPTH || selected.length >= MAX_FILES || totalBytes >= MAX_TOTAL_BYTES) return;
        const contents = await client.getContents(link.owner, link.repository, path, link.defaultBranch);
        const entries = Array.isArray(contents) ? contents : [contents];
        for (const entry of entries) {
          if (selected.length >= MAX_FILES || totalBytes >= MAX_TOTAL_BYTES) break;
          if (entry.type === "dir") {
            const mayContainSources = depth === 0 || /(^|\/)(docs?|documentation|adr|architecture|decisions)(\/|$)/i.test(entry.path);
            if (mayContainSources && !BLOCKED_PARTS.test(entry.path)) await walk(entry.path, depth + 1);
          } else if (entry.type === "file" && isSafeGitProjectSourcePath(entry.path) && entry.size <= MAX_FILE_BYTES && totalBytes + entry.size <= MAX_TOTAL_BYTES) {
            selected.push(entry); totalBytes += entry.size;
          } else if (entry.type === "file" && isSafeGitProjectSourcePath(entry.path)) result.skipped += 1;
        }
      };
      await walk();
      const seen: string[] = [];
      for (const item of selected) {
        const file = item.content ? item : await client.getContents(link.owner, link.repository, item.path, link.defaultBranch);
        if (Array.isArray(file) || file.type !== "file") continue;
        const content = decode(file);
        if (content.includes("\u0000")) { result.skipped += 1; continue; }
        seen.push(file.path);
        const existing = await prisma.projectSource.findUnique({ where: { repositoryLinkId_path: { repositoryLinkId: link.id, path: file.path } }, select: { id: true, contentSha: true } });
        await prisma.projectSource.upsert({
          where: { repositoryLinkId_path: { repositoryLinkId: link.id, path: file.path } },
          create: { projectId: link.projectId, repositoryLinkId: link.id, title: file.path, path: file.path, url: file.html_url, content, summary: summary(content), branch: link.defaultBranch, contentSha: file.sha, commitSha: branch.commit.id, lastSyncedAt: syncedAt },
          update: { title: file.path, url: file.html_url, content, summary: summary(content), status: "processed", branch: link.defaultBranch, contentSha: file.sha, commitSha: branch.commit.id, lastSyncedAt: syncedAt },
        });
        if (existing) result.updated += Number(existing.contentSha !== file.sha);
        else result.created += 1;
      }
      const archived = await prisma.projectSource.updateMany({ where: { repositoryLinkId: link.id, inputMode: "git", status: { not: "archived" }, ...(seen.length ? { path: { notIn: seen } } : {}) }, data: { status: "archived", lastSyncedAt: syncedAt } });
      result.archived += archived.count;
      await prisma.giteaRepositoryLink.update({ where: { id: link.id }, data: { lastSyncAt: syncedAt, syncStatus: "ready" } });
    } catch (error) {
      result.errors.push({ repository: `${link.owner}/${link.repository}`, code: error instanceof Error ? error.message : "GIT_SOURCE_SYNC_FAILED" });
    }
  }
  return result;
};
