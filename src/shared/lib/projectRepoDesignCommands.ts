import type { Project, RepoBlueprint, RepoBuilderMode, RepoExpansionBrief } from "./model";
import { getContextPacksForProject } from "./projectbrainSelectors";
import { formatSkillsForCodexHandoff, getActiveProjectSkills } from "./codexSkills";

type Dependencies = {
  findProject: (projectId: string) => Project | undefined;
  updateProject: (project: Project) => void | boolean;
  now?: () => string;
};

type RepoExpansionInput = {
  expansionType: RepoBuilderMode;
  targetArea: string;
  designDocumentationIds?: string[];
  sourceEntityIds?: string[];
  objective?: string;
  linkedRepositoryIntakeIds?: string[];
  linkedRepositoryGapIds?: string[];
  suggestedFiles?: string[];
  skillIds?: string[];
};

export const createProjectRepoDesignCommands = ({ findProject, updateProject, now: clock = () => new Date().toISOString() }: Dependencies) => {
  const buildRepoArtifacts = (project: Project, blueprintId: string): RepoBlueprint["artifacts"] => {
    const firstRunFolders = project.firstRun?.repoFolders ?? [];
    const baseFolders = firstRunFolders.length ? firstRunFolders : ["src/features", "src/shared", "docs", "scripts", "tests", "deploy"];
    const acceptedReviewIds = (project.starterReviewItems ?? [])
      .filter((item) => ["accepted", "edited", "merged", "converted"].includes(item.attribution?.approvalState ?? "pending"))
      .map((item) => item.id);
    const sourceIds = (project.sourceLibrary ?? [])
      .filter((source) => source.status !== "archived")
      .slice(0, 6)
      .map((source) => source.id);
    const folderArtifacts = baseFolders.map((folder, index) => ({
      id: `${blueprintId}-folder-${index}`,
      path: folder.replace(/^\//, ""),
      kind: "folder" as const,
      purpose: `Repository area for ${folder.replace(/[/-]/g, " ")}.`,
      owner: folder.includes("doc") ? "docs" as const : folder.includes("test") ? "qa" as const : folder.includes("deploy") ? "infra" as const : "shared" as const,
      status: "recommended" as const,
      dependsOn: [],
      sourceEntityIds: [...acceptedReviewIds, ...sourceIds].slice(0, 8),
    }));
    const firstSlice = project.firstRun?.firstSlice ?? project.workspaceState?.primaryObjective ?? project.description;
    const coreFiles: RepoBlueprint["artifacts"] = [
      {
        id: `${blueprintId}-readme`,
        path: "README.md",
        kind: "doc",
        purpose: "Human-readable project entrypoint with scope, install flow, usage and validation notes.",
        owner: "root",
        status: "required",
        dependsOn: [],
        sourceEntityIds: acceptedReviewIds,
        starterContent: `# ${project.name}\n\n${project.description}\n\n## First implementation slice\n${firstSlice}\n`,
      },
      {
        id: `${blueprintId}-agent`,
        path: "AGENTS.md",
        kind: "doc",
        purpose: "Repository instructions for automation agents: project rules, validation commands, protected files and delivery expectations.",
        owner: "docs",
        status: "required",
        dependsOn: [`${blueprintId}-readme`],
        sourceEntityIds: acceptedReviewIds,
        starterContent: `# Agent instructions for ${project.name}\n\nWork from reviewed context only. Keep changes incremental, validate before delivery and document files changed.`,
      },
      {
        id: `${blueprintId}-todo`,
        path: "docs/STATUS_CHECKLIST.md",
        kind: "doc",
        purpose: "Checkable todo/status list with completed, open and deferred work for each build round.",
        owner: "docs",
        status: "required",
        dependsOn: [`${blueprintId}-readme`],
        sourceEntityIds: [project.id],
      },
      {
        id: `${blueprintId}-validation`,
        path: "scripts/validate-repo.mjs",
        kind: "script",
        purpose: "Single command validation scaffold for typecheck, lint, tests, release hygiene and ProjectBrain regression guards.",
        owner: "qa",
        status: "recommended",
        dependsOn: [],
        sourceEntityIds: [project.id],
      },
      {
        id: `${blueprintId}-env`,
        path: ".env.example",
        kind: "config",
        purpose: "Safe environment variable template without secrets.",
        owner: "root",
        status: "recommended",
        dependsOn: [],
        sourceEntityIds: [],
      },
    ];
    return [...coreFiles, ...folderArtifacts];
  };

  const buildRepoSlices = (project: Project, blueprintId: string): RepoBlueprint["implementationSlices"] => {
    const firstSlice = project.firstRun?.firstSlice ?? project.workspaceState?.primaryObjective ?? project.description;
    const acceptedReviews = (project.starterReviewItems ?? []).filter((item) => ["accepted", "edited", "merged", "converted"].includes(item.attribution?.approvalState ?? "pending"));
    const sourceCount = (project.sourceLibrary ?? []).filter((source) => source.status !== "archived").length;
    return [
      {
        id: `${blueprintId}-slice-1`,
        title: "Foundation repo scaffold",
        objective: `Create the repository skeleton, validation entrypoints and agent instructions for ${project.name}.`,
        filesToCreate: ["README.md", "AGENTS.md", "docs/STATUS_CHECKLIST.md", "scripts/validate-repo.mjs", ".env.example"],
        filesToModify: [],
        acceptanceChecks: ["Repo opens from README without missing setup steps.", "AGENTS.md tells Codex exactly how to work safely.", "Validation command is documented and can fail loudly."],
        validationCommands: ["pnpm run typecheck", "pnpm run audit:all"],
        rollbackNotes: ["Remove generated scaffold files only; do not delete existing source docs or reviewed context."],
        reviewGate: "Approve the scaffold plan before treating it as implementation truth.",
      },
      {
        id: `${blueprintId}-slice-2`,
        title: "First product slice",
        objective: firstSlice,
        filesToCreate: ["src/features/<first-slice>/README.md", "src/features/<first-slice>/index.ts"],
        filesToModify: ["README.md", "docs/STATUS_CHECKLIST.md"],
        acceptanceChecks: ["The first slice is small enough for one build pass.", "Output includes changed files, validation evidence and rollback notes.", "No pending review item is used as fact."],
        validationCommands: ["pnpm run typecheck", "pnpm run audit:release"],
        rollbackNotes: ["Keep the feature isolated behind its folder or route so rollback is localized."],
        reviewGate: acceptedReviews.length ? `${acceptedReviews.length} accepted review inputs available.` : "Accept at least one review input before implementation.",
      },
      {
        id: `${blueprintId}-slice-3`,
        title: "Source-backed documentation expansion",
        objective: `Convert ${sourceCount} preserved sources into reviewed docs, context packs and implementation prompts.`,
        filesToCreate: ["docs/source-map.md", "docs/implementation-context.md"],
        filesToModify: ["AGENTS.md", "docs/STATUS_CHECKLIST.md"],
        acceptanceChecks: ["Every source-backed statement links to a source/review item.", "Media assets are referenced from Source Library rather than pasted ad hoc."],
        validationCommands: ["pnpm run audit:source-library", "pnpm run audit:history-center"],
        rollbackNotes: ["Archive generated docs from history if they are not accepted; source originals remain intact."],
        reviewGate: "Source promotions must pass through Review Queue before becoming docs.",
      },
    ];
  };

  const generateRepoBlueprint = (projectId: string) => {
    const project = findProject(projectId);
    if (!project) return undefined;
    const now = clock();
    const blueprintId = `repo-blueprint-${projectId}`;
    const existing = project.repoBlueprints?.find((item) => item.id === blueprintId);
    const acceptedReviewIds = (project.starterReviewItems ?? [])
      .filter((item) => ["accepted", "edited", "merged", "converted"].includes(item.attribution?.approvalState ?? "pending"))
      .map((item) => item.id);
    const contextPackIds = [...(project.starterContextPacks ?? []), ...getContextPacksForProject(projectId)].map((pack) => pack.id).slice(0, 6);
    const activeSkills = getActiveProjectSkills(project);
    const skillBlock = formatSkillsForCodexHandoff(activeSkills);
    const skillValidationCommands = activeSkills.flatMap((skill) => skill.validationCommands);
    const artifacts = buildRepoArtifacts(project, blueprintId);
    const implementationSlices = buildRepoSlices(project, blueprintId);
    const riskNotes = [
      acceptedReviewIds.length ? "Use accepted review inputs as the execution boundary." : "No accepted review input yet; keep generated repo plan in draft until review is completed.",
      (project.sourceLibrary ?? []).length ? "Original sources are preserved; reference them rather than duplicating uncontrolled context." : "No source library input yet; capture repo requirements before heavy implementation.",
      "Keep generated tasks small and reviewable; avoid turning ProjectBrain into an uncontrolled project-management backlog.",
    ];
    const blueprint: RepoBlueprint = {
      id: blueprintId,
      projectId,
      title: `${project.name} repository blueprint`,
      summary: `Repo scaffold and expansion plan for ${project.name}, derived from Guided Start, reviewed items, sources and context packs.`,
      generatedAt: existing?.generatedAt ?? now,
      updatedAt: now,
      status: acceptedReviewIds.length ? "review-ready" : "draft",
      stackProfile: Array.from(new Set([project.domain, ...(project.firstRun?.repoFolders ?? []).map((folder) => folder.split("/")[0]), "docs", "validation"].filter(Boolean))),
      folderStrategy: "Feature-first repository layout with shared foundations, docs as first-class artifacts, validation scripts and AI-agent handoff instructions.",
      artifacts,
      implementationSlices,
      codexHandoff: [
        `You are extending the repository for ${project.name}.`,
        `Primary objective: ${project.firstRun?.firstSlice ?? project.workspaceState?.primaryObjective ?? project.description}`,
        "Use only reviewed ProjectBrain context as factual input.",
        skillBlock,
        "Create small, checkable changes. Include changed files, validation commands, rollback notes and an updated todo/status list.",
        `Skill validation commands: ${Array.from(new Set(skillValidationCommands)).join(", ") || "none selected"}.`,
        `Start with: ${implementationSlices[0]?.title}.`,
      ].join("\n"),
      sourceReviewItemIds: acceptedReviewIds,
      contextPackIds,
      riskNotes,
      skillIds: activeSkills.map((skill) => skill.id),
      attribution: { createdBy: "chatgpt", approvalState: "pending" },
    };
    const nextBlueprints = existing
      ? (project.repoBlueprints ?? []).map((item) => item.id === blueprintId ? blueprint : item)
      : [blueprint, ...(project.repoBlueprints ?? [])];
    const persisted = updateProject({
      ...project,
      repoBlueprints: nextBlueprints,
      starterOperatingLog: [
        ...(project.starterOperatingLog ?? []),
        {
          id: `log-${blueprintId}-${now}`,
          projectId,
          timestamp: now,
          type: "project update",
          title: existing ? "Repo blueprint refreshed" : "Repo blueprint generated",
          summary: `${blueprint.title} contains ${artifacts.length} artifacts, ${implementationSlices.length} implementation slices and ${activeSkills.length} active Codex skills.`,
          linkedEntityIds: [blueprintId, ...acceptedReviewIds, ...activeSkills.map((skill) => skill.id)],
          source: "Repo Builder",
        },
      ],
    });
    if (persisted === false) return undefined;
    return blueprint;
  };


  const buildRepoExpansionSlices = (briefId: string, targetArea: string, objective: string): RepoExpansionBrief["implementationSlices"] => [
    {
      id: `${briefId}-slice-1`,
      title: "Design-to-repo alignment",
      objective: `Map the accepted design intent for ${targetArea} to concrete repository files before writing implementation code. ${objective}`,
      filesToCreate: [`docs/design/${targetArea.replace(/\W+/g, "-").toLowerCase()}-implementation-map.md`],
      filesToModify: ["README.md", "AGENTS.md", "docs/STATUS_CHECKLIST.md"],
      acceptanceChecks: ["Every repo change links back to a design/source/review input.", "The expansion boundary is small enough for one build pass.", "No pending review item is treated as accepted design truth."],
      validationCommands: ["pnpm run audit:repo-builder", "pnpm run audit:history-center"],
      rollbackNotes: ["Remove the implementation map and revert only files listed in the expansion brief."],
      reviewGate: "Approve or edit this expansion brief before generating a Codex run.",
    },
    {
      id: `${briefId}-slice-2`,
      title: "Targeted repo expansion",
      objective: `Implement the smallest useful repo expansion for ${targetArea}.`,
      filesToCreate: [`src/features/${targetArea.replace(/\W+/g, "-").toLowerCase()}/README.md`],
      filesToModify: ["docs/STATUS_CHECKLIST.md"],
      acceptanceChecks: ["The change is isolated to the target area.", "The handoff reports changed files, validation evidence and rollback notes.", "Design documentation is updated if implementation decisions changed."],
      validationCommands: ["pnpm run typecheck", "pnpm run audit:all"],
      rollbackNotes: ["Keep the target feature folder isolated so the expansion can be reverted without touching unrelated modules."],
      reviewGate: "Review build output in ProjectBrain before merging into repository truth.",
    },
  ];

  const generateRepoExpansionBrief = (projectId: string, input: RepoExpansionInput) => {
    const project = findProject(projectId);
    if (!project) return undefined;
    const now = clock();
    const targetArea = input.targetArea.trim() || project.firstRun?.firstSlice || project.workspaceState?.primaryObjective || "next repository expansion";
    const slug = targetArea.replace(/\W+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "next-expansion";
    const briefId = `repo-expansion-${projectId}-${slug}`;
    const existing = project.repoExpansionBriefs?.find((item) => item.id === briefId);
    const designDocIds = (input.designDocumentationIds?.length ? input.designDocumentationIds : (project.starterDocumentationItems ?? [])
      .filter((doc) => ["architecture docs", "feature specs", "API contract docs", "Codex instructions", "current state report"].includes(doc.kind))
      .slice(0, 4)
      .map((doc) => doc.id));
    const acceptedReviewIds = (project.starterReviewItems ?? [])
      .filter((item) => ["accepted", "edited", "merged", "converted"].includes(item.attribution?.approvalState ?? "pending"))
      .map((item) => item.id)
      .slice(0, 6);
    const sourceEntityIds = Array.from(new Set([...(input.sourceEntityIds ?? []), ...acceptedReviewIds, ...designDocIds])).slice(0, 10);
    const objective = input.objective?.trim() || `Expand the repository around ${targetArea} using accepted design documentation and reviewed ProjectBrain context.`;
    const requestedSkillIds = new Set(input.skillIds ?? []);
    const activeSkills = getActiveProjectSkills(project).filter((skill) =>
      requestedSkillIds.has(skill.id) ||
      skill.targetAreas.some((area) => targetArea.toLowerCase().includes(area.toLowerCase())) ||
      skill.targetAreas.some((area) => input.expansionType.includes(area)) ||
      ["repo-foundation-build", "repo-expansion-planning", "codex-handoff-packaging", "qa-qc-review"].includes(skill.id),
    );
    const skillBlock = formatSkillsForCodexHandoff(activeSkills);
    const skillValidationCommands = activeSkills.flatMap((skill) => skill.validationCommands);
    const gapRepositoryChanges: RepoExpansionBrief["repositoryChanges"] = (input.suggestedFiles ?? []).slice(0, 6).map((file, index) => ({
      id: `${briefId}-change-intake-gap-${index + 1}`,
      path: file,
      action: file.endsWith(".md") ? "document" as const : "create" as const,
      rationale: "Address a repository gap derived from imported repo evidence. Verify the path before treating it as live filesystem truth.",
      linkedDesignDocIds: designDocIds,
      linkedSourceIds: sourceEntityIds,
    }));
    const repositoryChanges: RepoExpansionBrief["repositoryChanges"] = [
      {
        id: `${briefId}-change-design-map`,
        path: `docs/design/${slug}-implementation-map.md`,
        action: "document",
        rationale: "Create a bridge between high-level design documentation and concrete repository work.",
        linkedDesignDocIds: designDocIds,
        linkedSourceIds: sourceEntityIds,
      },
      {
        id: `${briefId}-change-feature-readme`,
        path: `src/features/${slug}/README.md`,
        action: "create",
        rationale: "Give the expansion target a local implementation contract before code grows around it.",
        linkedDesignDocIds: designDocIds,
        linkedSourceIds: sourceEntityIds,
      },
      {
        id: `${briefId}-change-todo`,
        path: "docs/STATUS_CHECKLIST.md",
        action: "modify",
        rationale: "Keep the repository-wide checkable build status aligned with this expansion pass.",
        linkedDesignDocIds: designDocIds,
        linkedSourceIds: sourceEntityIds,
      },
      ...gapRepositoryChanges,
    ];
    const implementationSlices = buildRepoExpansionSlices(briefId, targetArea, objective);
    const acceptedBoundary = acceptedReviewIds.length ? `${acceptedReviewIds.length} accepted review inputs` : "no accepted review input yet";
    const brief: RepoExpansionBrief = {
      id: briefId,
      projectId,
      title: `${targetArea} repo expansion brief`,
      summary: `Design-driven repository expansion for ${targetArea}. It connects design documentation, accepted review input and concrete files to create/modify.`,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      status: acceptedReviewIds.length ? "review-ready" : "draft",
      expansionType: input.expansionType,
      targetArea,
      designDocumentationIds: designDocIds,
      sourceEntityIds,
      repositoryChanges,
      implementationSlices,
      acceptanceChecks: [
        "Expansion scope is connected to design documentation.",
        "Changed files are explicitly listed before implementation starts.",
        "Codex handoff includes validation and rollback expectations.",
      ],
      validationCommands: Array.from(new Set(["pnpm run typecheck", "pnpm run audit:repo-builder", "pnpm run audit:skills", ...skillValidationCommands, "pnpm run audit:all"])),
      codexHandoff: [
        `You are expanding the repository for ${project.name}.`,
        `Target area: ${targetArea}`,
        `Expansion mode: ${input.expansionType}`,
        `Objective: ${objective}`,
        `Reviewed boundary: ${acceptedBoundary}`,
        `Design docs to respect: ${designDocIds.length ? designDocIds.join(", ") : "none selected yet"}`,
        skillBlock,
        "Make a small, checkable repo expansion. Update design docs/STATUS_CHECKLIST when implementation changes the plan.",
        "Report changed files, validation commands, validation results, risks and rollback notes.",
      ].join("\n"),
      riskNotes: [
        input.linkedRepositoryIntakeIds?.length ? "This brief includes imported repository evidence; verify paths before treating them as live disk truth." : "",
        acceptedReviewIds.length ? "Accepted review items are available; use them as the factual boundary." : "No accepted review input yet; keep this brief as draft planning.",
        designDocIds.length ? "Design documentation is linked; preserve traceability from design to repo files." : "No design documentation selected; generate or approve docs before deep expansion.",
        "Keep Repo Builder as the repo-operating layer, not a separate backlog system.",
      ].filter(Boolean),
      skillIds: activeSkills.map((skill) => skill.id),
      linkedRepositoryIntakeIds: input.linkedRepositoryIntakeIds,
      linkedRepositoryGapIds: input.linkedRepositoryGapIds,
      attribution: { createdBy: "chatgpt", approvalState: "pending" },
    };
    const nextBriefs = existing
      ? (project.repoExpansionBriefs ?? []).map((item) => item.id === briefId ? brief : item)
      : [brief, ...(project.repoExpansionBriefs ?? [])];
    const persisted = updateProject({
      ...project,
      repoExpansionBriefs: nextBriefs,
      starterOperatingLog: [
        ...(project.starterOperatingLog ?? []),
        {
          id: `log-${briefId}-${now}`,
          projectId,
          timestamp: now,
          type: "project update",
          title: existing ? "Repo expansion brief refreshed" : "Repo expansion brief generated",
          summary: `${brief.title} links ${designDocIds.length} design docs, ${sourceEntityIds.length} source/review inputs, ${repositoryChanges.length} repo changes and ${activeSkills.length} Codex skills.`,
          linkedEntityIds: [briefId, ...sourceEntityIds, ...activeSkills.map((skill) => skill.id)],
          source: "Repo Builder",
        },
      ],
    });
    if (persisted === false) return undefined;
    return brief;
  };


  return { generateRepoBlueprint, generateRepoExpansionBrief };
};
