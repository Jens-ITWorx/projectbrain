import type { Project, ProjectSourceAsset, ProjectSourceItem, ProjectSourceKind } from "./model";
import { getContextPacksForProject } from "./projectbrainSelectors";

export type AddProjectSourceInput = {
  title: string;
  kind: ProjectSourceKind;
  inputMode: ProjectSourceItem["inputMode"];
  text: string;
  url?: string;
  originalName?: string;
  assetFiles?: Array<{ name: string; type?: string; size?: number }>;
};

type Dependencies = {
  findProject: (projectId: string) => Project | undefined;
  updateProject: (project: Project) => void | boolean;
  getContextPacks?: typeof getContextPacksForProject;
  now?: () => string;
  epoch?: () => number;
};

const summariseSourceText = (text: string) => {
  const compact = text.replace(/\s+/g, " ").trim();
  if (!compact) return "No readable content captured yet.";
  return compact.length > 180 ? `${compact.slice(0, 180)}...` : compact;
};

const documentationTargetsForSource = (
  kind: ProjectSourceKind,
  text: string,
): Array<ProjectSourceItem["suggestedDocumentationTargets"][number]> => {
  const value = `${kind} ${text}`.toLowerCase();
  const targets: Array<ProjectSourceItem["suggestedDocumentationTargets"][number]> = [];
  if (value.includes("api") || value.includes("endpoint")) targets.push("API contract docs");
  if (value.includes("architecture") || value.includes("database") || value.includes("docker")) targets.push("architecture docs");
  if (value.includes("feature") || value.includes("requirement") || value.includes("workflow")) targets.push("feature specs");
  if (value.includes("decision") || value.includes("chosen")) targets.push("decision log");
  if (kind === "link" || value.includes("readme")) targets.push("README summary");
  return targets.length ? [...new Set(targets)] : ["feature specs", "current state report"];
};

const inferAssets = (
  projectId: string,
  sourceId: string,
  title: string,
  files: AddProjectSourceInput["assetFiles"] = [],
  text: string,
  createdAt: string,
): ProjectSourceAsset[] => {
  const imageMarkdownMatches = Array.from(text.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)).map((match) => match[1]);
  const imageUrlMatches = Array.from(text.matchAll(/https?:\/\/\S+?\.(?:png|jpg|jpeg|gif|webp|svg)(?:\?\S*)?/gi)).map((match) => match[0]);
  const fileAssets = files.map((file, index) => ({
    id: `asset-${sourceId}-${index}`,
    sourceId,
    projectId,
    filename: file.name,
    assetType: (file.type?.startsWith("image/") || /\.(png|jpe?g|gif|webp|svg)$/i.test(file.name) ? "image" : "document") as ProjectSourceAsset["assetType"],
    mimeType: file.type,
    sizeBytes: file.size,
    description: `${file.name} captured with ${title}.`,
    relevance: "medium" as const,
    extractedFrom: title,
    createdAt,
  }));
  const textAssets = [...new Set([...imageMarkdownMatches, ...imageUrlMatches])].map((asset, index) => ({
    id: `asset-${sourceId}-embedded-${index}`,
    sourceId,
    projectId,
    filename: asset.split("/").pop()?.replace(/[?#].*$/, "") || `embedded-image-${index + 1}`,
    assetType: "embedded-media" as const,
    description: `Image reference detected in source text: ${asset}`,
    relevance: "high" as const,
    extractedFrom: title,
    createdAt,
  }));
  return [...fileAssets, ...textAssets];
};

export const createProjectSourceCommands = ({
  findProject,
  updateProject,
  getContextPacks = getContextPacksForProject,
  now = () => new Date().toISOString(),
  epoch = () => Date.now(),
}: Dependencies) => {
  const addProjectSource = (projectId: string, input: AddProjectSourceInput) => {
    const project = findProject(projectId);
    if (!project) return undefined;
    const timestamp = now();
    const sourceId = `src-${projectId}-${epoch()}`;
    const assets = inferAssets(projectId, sourceId, input.title, input.assetFiles, input.text, timestamp);
    const candidatePackIds = [...(project.starterContextPacks ?? []), ...getContextPacks(projectId)]
      .filter((pack) => {
        const haystack = `${pack.title} ${pack.summary} ${pack.category}`.toLowerCase();
        const source = `${input.title} ${input.text}`.toLowerCase();
        return source.split(/\W+/).some((word) => word.length > 4 && haystack.includes(word));
      })
      .slice(0, 3)
      .map((pack) => pack.id);
    const sourceItem: ProjectSourceItem = {
      id: sourceId,
      projectId,
      title: input.title.trim() || "Untitled source",
      kind: input.kind,
      inputMode: input.inputMode,
      originalName: input.originalName,
      url: input.url,
      text: input.text,
      summary: summariseSourceText(input.text || input.url || input.originalName || input.title),
      status: assets.length ? "processed" : "captured",
      suggestedDocumentationTargets: documentationTargetsForSource(input.kind, input.text),
      suggestedContextPackIds: candidatePackIds,
      extractedAssetIds: assets.map((asset) => asset.id),
      createdAt: timestamp,
      updatedAt: timestamp,
      attribution: { createdBy: "human", approvalState: "pending" },
    };
    const persisted = updateProject({
      ...project,
      sourceLibrary: [sourceItem, ...(project.sourceLibrary ?? [])],
      mediaAssets: [...assets, ...(project.mediaAssets ?? [])],
      starterOperatingLog: [...(project.starterOperatingLog ?? []), {
        id: `log-${sourceId}`, projectId, timestamp, type: "project update", title: "Source captured",
        summary: `${sourceItem.title} was saved to the project source library with ${assets.length} extracted media/document assets.`,
        linkedEntityIds: [sourceId, ...assets.map((asset) => asset.id)], source: "Source Library",
      }],
    });
    if (persisted === false) return undefined;
    return sourceItem;
  };

  const promoteSourceToReview = (projectId: string, sourceId: string) => {
    const project = findProject(projectId);
    const source = project?.sourceLibrary?.find((item) => item.id === sourceId);
    if (!project || !source || source.createdReviewItemId) return false;
    const timestamp = now();
    const reviewId = source.createdReviewItemId ?? `rq-source-${source.id}`;
    const reviewItem = {
      id: reviewId, projectId, type: "documentation update" as const, title: `Review source intake: ${source.title}`,
      description: `${source.summary} Suggested documentation targets: ${source.suggestedDocumentationTargets.join(", ")}.`,
      priority: "normal" as const, source: "Source Library", confidence: 72,
      evidenceStrength: source.extractedAssetIds.length ? "strong" as const : "medium" as const,
      verificationState: "needs evidence" as const,
      suggestedAction: "Approve the extracted source summary before using it in documentation, context packs or implementation prompts.",
      availableActions: ["accept", "edit", "reject", "convert"] as Array<"accept" | "edit" | "reject" | "convert">,
      attribution: { createdBy: "human" as const, originalInput: source.text, approvalState: "pending" as const }, createdAt: timestamp,
    };
    const existingReviews = project.starterReviewItems ?? [];
    const persisted = updateProject({
      ...project,
      sourceLibrary: (project.sourceLibrary ?? []).map((item) => item.id === sourceId ? { ...item, status: "queued", createdReviewItemId: reviewId, updatedAt: timestamp } : item),
      starterReviewItems: existingReviews.some((item) => item.id === reviewId) ? existingReviews.map((item) => item.id === reviewId ? reviewItem : item) : [reviewItem, ...existingReviews],
      starterOperatingLog: [...(project.starterOperatingLog ?? []), {
        id: `log-${reviewId}`, projectId, timestamp, type: "project update", title: "Source promoted to Review Queue",
        summary: `${source.title} is queued as a review-gated documentation/knowledge update.`, linkedEntityIds: [sourceId, reviewId], source: "Source Library",
      }],
    });
    return persisted !== false;
  };

  const archiveProjectSource = (projectId: string, sourceId: string) => {
    const project = findProject(projectId);
    const source = project?.sourceLibrary?.find((item) => item.id === sourceId);
    if (!project || !source || source.status === "archived") return false;
    const timestamp = now();
    const persisted = updateProject({ ...project,
      sourceLibrary: (project.sourceLibrary ?? []).map((item) => item.id === sourceId ? { ...item, status: "archived", updatedAt: timestamp } : item),
      starterOperatingLog: [...(project.starterOperatingLog ?? []), {
        id: `log-archive-${sourceId}-${timestamp}`, projectId, timestamp, type: "project update", title: "Source archived",
        summary: `Source ${sourceId} was archived from the active source library.`, linkedEntityIds: [sourceId], source: "Source Library",
      }],
    });
    return persisted !== false;
  };

  return { addProjectSource, promoteSourceToReview, archiveProjectSource };
};
