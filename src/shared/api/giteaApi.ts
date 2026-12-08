import { httpClient } from "./httpClient";
import type { FeatureDelivery } from "@/shared/lib/featureDeliveryModel";

export type GiteaStatus = {
  configured: boolean; reachable: boolean; baseUrl?: string; identity?: string; mcpEnabled: boolean;
  mcpUrl?: string; publicUrl?: string; linkedRepositories: number; error?: string;
};
export type GiteaRepositoryOption = {
  id: number; name: string; fullName: string; description?: string; private: boolean; archived: boolean;
  defaultBranch: string; htmlUrl: string; updatedAt: string; canPush: boolean;
};
export type GiteaRepositoryLink = {
  id: string; projectId: string; projectSlug: string; projectName: string; owner: string; repository: string;
  fullName: string; defaultBranch: string; accessMode: "read_only" | "read_write"; lastVerifiedAt?: string; htmlUrl?: string;
  role: "primary" | "frontend" | "backend" | "infra" | "docs" | "shared" | "other"; isPrimary: boolean;
};
export type GiteaTreeEntry = {
  type: "file" | "dir" | "symlink" | "submodule"; name: string; path: string; sha: string; size: number; html_url?: string; download_url?: string;
};
export type GiteaBranch = { name: string; commit: { id: string; message?: string; timestamp?: string }; protected: boolean };
export type GiteaPullRequest = {
  id: number; number: number; title: string; state: string; html_url: string; merged: boolean; mergeable?: boolean; draft?: boolean; merged_at?: string; merge_commit_sha?: string; created_at: string; updated_at: string;
  head: { ref: string; sha: string }; base: { ref: string; sha: string };
};
export type GiteaWorkspace = {
  link: GiteaRepositoryLink; path: string; ref: string; entries: GiteaTreeEntry[]; branches: GiteaBranch[]; pullRequests: GiteaPullRequest[];
};
export type GiteaFile = { path: string; ref: string; sha: string; size: number; content: string; htmlUrl?: string };
export type GiteaValidationSyncResult = {
  delivery: FeatureDelivery;
  validationPolicy?: { validationMode: "ci_v1" | "protected_source"; repositoryId?: number; policySha256?: string; defaultBranch?: string };
  branch?: string;
  headSha?: string;
  run?: { id: number; run_number: number; html_url: string; path: string; head_branch: string; head_sha: string; status: string; conclusion: string | null };
  runs?: Array<{ id: number; run_number: number; html_url: string; path: string; head_branch: string; head_sha: string; status: string; conclusion: string | null }>;
  successful?: boolean | null;
  validationWorkflowRequired?: boolean;
};

export const giteaApi = {
  status: async () => (await httpClient.get<GiteaStatus>("/api/integrations/gitea/status")).data,
  repositories: async () => (await httpClient.get<GiteaRepositoryOption[]>("/api/integrations/gitea/repositories")).data,
  projectLink: async (projectId: string) => (await httpClient.get<GiteaRepositoryLink>(`/api/projects/${encodeURIComponent(projectId)}/gitea`)).data,
  projectRepositories: async (projectId: string) => (await httpClient.get<GiteaRepositoryLink[]>(`/api/projects/${encodeURIComponent(projectId)}/gitea/repositories`)).data,
  linkProject: async (projectId: string, repository: string, accessMode: "read_only" | "read_write", options: { role?: GiteaRepositoryLink["role"]; isPrimary?: boolean; transfer?: boolean } = {}) => (await httpClient.put<GiteaRepositoryLink>(`/api/projects/${encodeURIComponent(projectId)}/gitea`, { repository, accessMode, ...options })).data,
  unlinkProject: async (projectId: string) => (await httpClient.delete<{ removed: boolean }>(`/api/projects/${encodeURIComponent(projectId)}/gitea`)).data,
  unlinkProjectRepository: async (projectId: string, repositoryLinkId: string) => (await httpClient.delete<{ removed: boolean }>(`/api/projects/${encodeURIComponent(projectId)}/gitea/repositories/${encodeURIComponent(repositoryLinkId)}`)).data,
  workspace: async (projectId: string, path = "", ref?: string, repositoryId?: string) => {
    const query = new URLSearchParams({ path }); if (ref) query.set("ref", ref); if (repositoryId) query.set("repositoryId", repositoryId);
    return (await httpClient.get<GiteaWorkspace>(`/api/projects/${encodeURIComponent(projectId)}/gitea/workspace?${query}`)).data;
  },
  file: async (projectId: string, path: string, ref?: string, repositoryId?: string) => {
    const query = new URLSearchParams({ path }); if (ref) query.set("ref", ref); if (repositoryId) query.set("repositoryId", repositoryId);
    return (await httpClient.get<GiteaFile>(`/api/projects/${encodeURIComponent(projectId)}/gitea/file?${query}`)).data;
  },
  createBranch: async (projectId: string, deliveryId: string, branch: string, sourceBranch?: string, repositoryId?: string) => (await httpClient.post<{ branch: GiteaBranch; repository: string; delivery: FeatureDelivery }>(`/api/projects/${encodeURIComponent(projectId)}/gitea/branches`, { deliveryId, branch, sourceBranch, repositoryId })).data,
  saveFile: async (projectId: string, input: { deliveryId: string; branch: string; path: string; content: string; message: string; expectedSha?: string }) => (await httpClient.put<{ repository: string; branch: string; path: string; action: "created" | "updated"; delivery: FeatureDelivery }>(`/api/projects/${encodeURIComponent(projectId)}/gitea/file`, input)).data,
  deleteFile: async (projectId: string, input: { deliveryId: string; branch: string; path: string; message: string; expectedSha: string }) => (await httpClient.delete<{ repository: string; branch: string; path: string; delivery: FeatureDelivery }>(`/api/projects/${encodeURIComponent(projectId)}/gitea/file`, { body: input })).data,
  syncValidation: async (projectId: string, deliveryId: string) => (await httpClient.post<GiteaValidationSyncResult>(`/api/projects/${encodeURIComponent(projectId)}/feature-deliveries/${encodeURIComponent(deliveryId)}/validation/sync`, {})).data,
  createPullRequest: async (projectId: string, input: { deliveryId: string; branch: string; title: string; body: string }) => (await httpClient.post<{ repository: string; pullRequest: GiteaPullRequest; delivery: FeatureDelivery }>(`/api/projects/${encodeURIComponent(projectId)}/gitea/pull-requests`, input)).data,
  mergePullRequest: async (projectId: string, number: number, input: { deliveryId: string; expectedHeadSha: string; method?: "merge" | "rebase" | "rebase-merge" | "squash" | "fast-forward-only"; deleteBranch?: boolean }) => (await httpClient.post<{ repository: string; pullRequest: GiteaPullRequest; delivery: FeatureDelivery; branchDeleted: boolean; branchCleanupError?: string; verificationQueued: boolean }>(`/api/projects/${encodeURIComponent(projectId)}/gitea/pull-requests/${number}/merge`, input)).data,
  reconcileDelivery: async (projectId: string, deliveryId: string) => (await httpClient.post<{ delivery: FeatureDelivery; pullRequest: GiteaPullRequest }>(`/api/projects/${encodeURIComponent(projectId)}/feature-deliveries/${encodeURIComponent(deliveryId)}/reconcile`, {})).data,
};
