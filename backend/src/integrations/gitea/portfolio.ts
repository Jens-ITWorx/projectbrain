import type { AppEnv } from "../../config/env.js";
import { getGiteaClient, listLinkedRepositories, type LinkedRepository } from "./service.js";

export type PortfolioRepository = {
  id: string;
  owner: string;
  repository: string;
  fullName: string;
  description?: string;
  private: boolean;
  archived: boolean;
  defaultBranch: string;
  htmlUrl: string;
  updatedAt: string;
  canPush: boolean;
  linked: boolean;
  link?: Pick<
    LinkedRepository,
    | "id"
    | "projectId"
    | "projectSlug"
    | "projectName"
    | "accessMode"
    | "role"
    | "isPrimary"
    | "syncStatus"
  >;
};

/**
 * Project the complete repository inventory visible to ProjectBrain's scoped
 * Gitea identity without creating or moving any ProjectBrain ownership links.
 *
 * GiteaRepositoryLink intentionally remains the write/delivery boundary. This
 * projection exists only for portfolio discovery, search and read-only fetch so
 * an aggregate workspace can see repositories that have not been linked to an
 * individual ProjectBrain project yet.
 */
export const listPortfolioRepositories = async (env: AppEnv): Promise<PortfolioRepository[]> => {
  const [repositories, links] = await Promise.all([
    getGiteaClient(env).listRepositories(),
    listLinkedRepositories(),
  ]);
  const linksByRepository = new Map(links.map((link) => [link.fullName.toLowerCase(), link]));

  return repositories
    .map((repository) => {
      const link = linksByRepository.get(repository.full_name.toLowerCase());
      return {
        id: `gitea-repository:${repository.id}`,
        owner: repository.owner.login,
        repository: repository.name,
        fullName: repository.full_name,
        description: repository.description,
        private: repository.private,
        archived: repository.archived,
        defaultBranch: repository.default_branch,
        htmlUrl: repository.html_url,
        updatedAt: repository.updated_at,
        canPush: Boolean(repository.permissions?.push || repository.permissions?.admin),
        linked: Boolean(link),
        ...(link
          ? {
              link: {
                id: link.id,
                projectId: link.projectId,
                projectSlug: link.projectSlug,
                projectName: link.projectName,
                accessMode: link.accessMode,
                role: link.role,
                isPrimary: link.isPrimary,
                syncStatus: link.syncStatus,
              },
            }
          : {}),
      } satisfies PortfolioRepository;
    })
    .sort((left, right) => left.fullName.localeCompare(right.fullName));
};

export const portfolioFetchId = (
  repository: Pick<PortfolioRepository, "owner" | "repository">,
  ref: string,
  path: string,
) =>
  `gitea-repository://${encodeURIComponent(repository.owner)}/${encodeURIComponent(repository.repository)}/${encodeURIComponent(ref)}/${encodeURIComponent(path)}`;

export const parsePortfolioFetchId = (id: string) => {
  const match = id.match(/^gitea-repository:\/\/([^/]+)\/([^/]+)\/([^/]+)\/(.+)$/);
  if (!match) throw new Error("MCP_FETCH_ID_INVALID");
  return {
    owner: decodeURIComponent(match[1]),
    repository: decodeURIComponent(match[2]),
    ref: decodeURIComponent(match[3]),
    path: decodeURIComponent(match[4]),
  };
};
