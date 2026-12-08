import type { Project, RepoDeliveryPackage } from "./model";
import { formatSkillsForCodexHandoff, getActiveProjectSkills } from "./codexSkills";

export type RepoDeliveryInput = {
  packageType?: RepoDeliveryPackage["packageType"];
  blueprintId?: string;
  expansionBriefId?: string;
  targetArea?: string;
  linkedRepositoryIntakeIds?: string[];
  linkedRepositoryGapIds?: string[];
  suggestedFiles?: string[];
  gapSummary?: string;
  skillIds?: string[];
};

type Dependencies = {
  findProject: (projectId: string) => Project | undefined;
  updateProject: (project: Project) => void | boolean;
  now?: () => string;
};

export const createProjectRepoDeliveryCommands = ({ findProject, updateProject, now: clock = () => new Date().toISOString() }: Dependencies) => {
  const generateRepoDeliveryPackage = (projectId: string, input: RepoDeliveryInput) => {
    const project = findProject(projectId);
    if (!project) return undefined;
    const now = clock();
    const activeBlueprint = input.blueprintId
      ? project.repoBlueprints?.find((item) => item.id === input.blueprintId)
      : (project.repoBlueprints ?? []).find((item) => item.status !== "archived");
    const activeBrief = input.expansionBriefId
      ? project.repoExpansionBriefs?.find((item) => item.id === input.expansionBriefId)
      : (project.repoExpansionBriefs ?? []).find((item) => item.status !== "archived");
    const packageType = input.packageType ?? (activeBrief ? "expansion-handoff" : "foundation-handoff");
    const targetArea = input.targetArea?.trim() || activeBrief?.targetArea || project.firstRun?.firstSlice || project.workspaceState?.primaryObjective || "repository foundation";
    const slug = `${packageType}-${targetArea}`.replace(/\W+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "repo-package";
    const packageId = `repo-delivery-${projectId}-${slug}`;
    const existing = project.repoDeliveryPackages?.find((item) => item.id === packageId);
    const acceptedReviewIds = (project.starterReviewItems ?? [])
      .filter((item) => ["accepted", "edited", "merged", "converted"].includes(item.attribution?.approvalState ?? "pending"))
      .map((item) => item.id)
      .slice(0, 8);
    const designDocIds = Array.from(new Set([...(activeBrief?.designDocumentationIds ?? []), ...((project.starterDocumentationItems ?? [])
      .filter((doc) => ["architecture docs", "feature specs", "API contract docs", "Codex instructions", "current state report"].includes(doc.kind))
      .slice(0, 4)
      .map((doc) => doc.id))]));
    const sourceEntityIds = Array.from(new Set([...(activeBrief?.sourceEntityIds ?? []), ...(activeBlueprint?.sourceReviewItemIds ?? []), ...acceptedReviewIds])).slice(0, 12);
    const foundationFiles = (activeBlueprint?.artifacts ?? []).slice(0, 8).map((artifact) => ({
      id: `${packageId}-file-${artifact.id}`,
      path: artifact.path,
      changeType: artifact.status === "exists" ? "verify" as const : artifact.kind === "doc" ? "document" as const : "create" as const,
      purpose: artifact.purpose,
      sourceEntityIds: artifact.sourceEntityIds,
      acceptanceChecks: [`${artifact.path} matches the repository contract.`, "No file is created without a matching purpose in the handoff."],
    }));
    const expansionFiles = (activeBrief?.repositoryChanges ?? []).map((change) => ({
      id: `${packageId}-file-${change.id}`,
      path: change.path,
      changeType: change.action,
      purpose: change.rationale,
      sourceEntityIds: change.linkedSourceIds,
      acceptanceChecks: [`${change.path} is updated only for ${targetArea}.`, "Change is traceable to linked design/source inputs."],
    }));
    const gapFiles: RepoDeliveryPackage["fileManifest"] = (input.suggestedFiles ?? []).slice(0, 8).map((file, index) => ({
      id: `${packageId}-gap-file-${index + 1}`,
      path: file,
      changeType: file.endsWith(".md") ? "document" as const : "create" as const,
      purpose: input.gapSummary ?? "Address a repository gap derived from imported repository evidence.",
      sourceEntityIds: [...(input.linkedRepositoryIntakeIds ?? []), ...(input.linkedRepositoryGapIds ?? [])],
      acceptanceChecks: [
        "Verify imported path evidence before treating this file as existing repository truth.",
        "Keep the change inside the linked repository gap boundary.",
      ],
    }));
    const fileManifest = (packageType === "foundation-handoff" && foundationFiles.length ? [...gapFiles, ...foundationFiles] : [...gapFiles, ...expansionFiles, ...foundationFiles]).slice(0, 14);
    if (!fileManifest.length) return undefined;
    const requestedSkillIds = new Set(input.skillIds ?? []);
    const activeSkills = getActiveProjectSkills(project).filter((skill) => !requestedSkillIds.size || requestedSkillIds.has(skill.id) || ["codex-handoff-packaging", "qa-qc-review", "repo-expansion-planning"].includes(skill.id));
    const skillBlock = formatSkillsForCodexHandoff(activeSkills);
    const skillValidationCommands = activeSkills.flatMap((skill) => skill.validationCommands);
    const hasQaSkill = activeSkills.some((skill) => skill.category === "quality" || skill.id.includes("qa"));
    const executionSteps = [
      "Read AGENTS.md and docs/STATUS_CHECKLIST.md before changing files.",
      "Apply only the files listed in this package manifest unless a validation fix requires a small adjacent change.",
      "Keep implementation slices small and report changed files after each pass.",
      "Update documentation when implementation decisions refine the design.",
      "Stop and report if a required source or design decision is missing instead of inventing project truth.",
      hasQaSkill ? "Run the active QA/QC skill checklist before reporting completion." : "Warning: no QA/QC skill is active; keep this handoff in review until validation evidence is added.",
    ];
    const validationCommands = Array.from(new Set([...(activeBrief?.validationCommands ?? []), ...skillValidationCommands, "pnpm run typecheck", "pnpm run audit:repo-builder", "pnpm run audit:skills", "pnpm run audit:all"]));
    const rollbackPlan = [
      "Revert only files listed in the package manifest first.",
      "If validation changes touched adjacent files, list them separately in the rollback report.",
      "Do not delete Source Library originals, approved design docs or history records during rollback.",
      "Regenerate the package from Repo Builder after rollback if the scope changed.",
    ];
    const title = packageType === "foundation-handoff" ? `${project.name} foundation delivery package` : `${targetArea} repo delivery package`;
    const codexPrompt = [
      `You are working in the repository for ${project.name}.`,
      `Package type: ${packageType}`,
      `Target area: ${targetArea}`,
      activeBlueprint ? `Foundation blueprint: ${activeBlueprint.id}` : "Foundation blueprint: not selected",
      activeBrief ? `Expansion brief: ${activeBrief.id}` : "Expansion brief: not selected",
      `Reviewed boundary: ${acceptedReviewIds.length ? acceptedReviewIds.join(", ") : "none accepted yet; treat as draft planning"}`,
      `Design docs: ${designDocIds.length ? designDocIds.join(", ") : "none selected"}`,
      input.linkedRepositoryIntakeIds?.length ? `Repository intake evidence: ${input.linkedRepositoryIntakeIds.join(", ")}. This is imported evidence, not live disk truth.` : "",
      input.linkedRepositoryGapIds?.length ? `Repository gaps: ${input.linkedRepositoryGapIds.join(", ")}` : "",
      input.gapSummary ? `Gap summary: ${input.gapSummary}` : "",
      skillBlock,
      hasQaSkill ? "QA/QC skill active: include quality checklist evidence." : "QA/QC skill warning: no QA/QC skill active; add extra validation evidence and recommend enabling qa-qc-review.",
      "Work strictly from the package manifest. Return changed files, validation results, open risks and rollback notes.",
      "Do not broaden scope into a project-management system; this package is a repo-build pass.",
    ].filter(Boolean).join("\n");
    const deliveryPackage: RepoDeliveryPackage = {
      id: packageId,
      projectId,
      title,
      summary: `Codex-ready repository delivery package for ${targetArea}. It turns the selected foundation/expansion plan into a file manifest, execution steps, validation commands and rollback plan.`,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      status: acceptedReviewIds.length ? "ready" : "draft",
      packageType,
      targetArea,
      linkedBlueprintId: activeBlueprint?.id,
      linkedExpansionBriefId: activeBrief?.id,
      designDocumentationIds: designDocIds,
      sourceEntityIds,
      fileManifest,
      executionSteps,
      validationCommands: Array.from(new Set([...validationCommands, ...(input.linkedRepositoryIntakeIds?.length ? ["pnpm run audit:repository-intake"] : [])])),
      rollbackPlan,
      codexPrompt,
      handoffChecklist: [
        "Package has a clear target area.",
        "File manifest is explicit before coding starts.",
        "Design docs and reviewed inputs are linked.",
        "Active skill instructions are included.",
        "Validation commands are included.",
        "Rollback plan is included.",
      ],
      skillIds: activeSkills.map((skill) => skill.id),
      linkedRepositoryIntakeIds: input.linkedRepositoryIntakeIds,
      linkedRepositoryGapIds: input.linkedRepositoryGapIds,
      attribution: { createdBy: "chatgpt", approvalState: "pending" },
    };
    const nextPackages = existing
      ? (project.repoDeliveryPackages ?? []).map((item) => item.id === packageId ? deliveryPackage : item)
      : [deliveryPackage, ...(project.repoDeliveryPackages ?? [])];
    const persisted = updateProject({
      ...project,
      repoDeliveryPackages: nextPackages,
      starterOperatingLog: [
        ...(project.starterOperatingLog ?? []),
        {
          id: `log-${packageId}-${now}`,
          projectId,
          timestamp: now,
          type: "project update",
          title: existing ? "Repo delivery package refreshed" : "Repo delivery package generated",
          summary: `${deliveryPackage.title} contains ${fileManifest.length} file manifest entries, ${activeSkills.length} Codex skills and ${validationCommands.length} validation commands.`,
          linkedEntityIds: [packageId, ...(activeBlueprint?.id ? [activeBlueprint.id] : []), ...(activeBrief?.id ? [activeBrief.id] : []), ...sourceEntityIds, ...activeSkills.map((skill) => skill.id)],
          source: "Repo Builder",
        },
      ],
    });
    if (persisted === false) return undefined;
    return deliveryPackage;
  };


  return { generateRepoDeliveryPackage };
};
