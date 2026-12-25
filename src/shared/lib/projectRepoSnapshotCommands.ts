import type { Project, RepoStateSnapshot } from "./model";
import { getActiveProjectSkills, getSkillGapsForRepoState } from "./codexSkills";
import { deriveRepositoryGaps } from "./repositoryIntake";

type Dependencies = { findProject: (projectId: string) => Project | undefined; updateProject: (project: Project) => void | boolean; now?: () => string };

export const createProjectRepoSnapshotCommands = ({ findProject, updateProject, now: clock = () => new Date().toISOString() }: Dependencies) => {
  const generateRepoStateSnapshot = (projectId: string) => {
    const project = findProject(projectId);
    if (!project) return undefined;
    const now = clock();
    const activeBlueprints = (project.repoBlueprints ?? []).filter((item) => item.status !== "archived");
    const activeBriefs = (project.repoExpansionBriefs ?? []).filter((item) => item.status !== "archived");
    const activePackages = (project.repoDeliveryPackages ?? []).filter((item) => item.status !== "archived");
    const activePlans = (project.repoWorkPlans ?? []).filter((item) => item.status !== "archived");
    const activeIntakes = (project.repositoryIntakes ?? []).filter((item) => item.status !== "archived");
    const snapshotId = `repo-state-${projectId}-current`;
    const existing = project.repoStateSnapshots?.find((snapshot) => snapshot.id === snapshotId);
    const artifactPaths = activeBlueprints.flatMap((blueprint) => blueprint.artifacts.map((artifact) => artifact.path));
    const packagePaths = activePackages.flatMap((deliveryPackage) => deliveryPackage.fileManifest.map((file) => file.path));
    const workPlanPaths = activePlans.flatMap((plan) => plan.roadmapItems.flatMap((item) => item.filePaths));
    const importedPaths = activeIntakes.flatMap((intake) => intake.parsedEntries.filter((entry) => entry.kind !== "directory").map((entry) => entry.path));
    const importedDirectories = activeIntakes.flatMap((intake) => intake.parsedEntries.filter((entry) => entry.kind === "directory").map((entry) => entry.path));
    const plannedFiles = Array.from(new Set([...artifactPaths, ...packagePaths, ...workPlanPaths, ...importedPaths])).slice(0, 60);
    const knownRootFiles = plannedFiles.filter((path) => !path.includes("/")).slice(0, 20);
    const knownDirectories = Array.from(new Set([
      ...plannedFiles.filter((path) => path.includes("/")).map((path) => path.split("/").slice(0, -1).join("/")),
      ...importedDirectories,
    ])).slice(0, 40);
    const touchedAreas = Array.from(new Set([
      ...activeBriefs.map((brief) => brief.targetArea),
      ...activePackages.map((deliveryPackage) => deliveryPackage.targetArea),
      ...activePlans.flatMap((plan) => plan.roadmapItems.map((item) => item.targetArea)),
    ].filter(Boolean))).slice(0, 20);
    const acceptedReviewIds = (project.starterReviewItems ?? [])
      .filter((item) => ["accepted", "edited", "merged", "converted"].includes(item.attribution?.approvalState ?? "pending"))
      .map((item) => item.id);
    const activeSkills = getActiveProjectSkills(project);
    const skillGaps = getSkillGapsForRepoState(project, activeSkills);
    const intakeGaps = activeIntakes.flatMap((intake) =>
      deriveRepositoryGaps(intake, activeSkills, activeBlueprints, activePackages).map((gap) => ({ ...gap, sourceIntakeId: intake.id })),
    );
    const validationCommands = Array.from(new Set([
      ...activePackages.flatMap((deliveryPackage) => deliveryPackage.validationCommands),
      ...activePlans.flatMap((plan) => plan.validationStrategy),
      ...activeSkills.flatMap((skill) => skill.validationCommands),
      "pnpm run typecheck",
      "pnpm run audit:repo-builder",
      "pnpm run audit:skills",
      "pnpm run audit:all",
    ])).slice(0, 10);
    const gaps = [
      ...(activeBlueprints.length ? [] : [{
        id: `${snapshotId}-gap-foundation`,
        severity: "blocking" as const,
        area: "foundation" as const,
        title: "No foundation blueprint yet",
        recommendation: "Generate a foundation blueprint before asking Codex to create or restructure repository files.",
        relatedPaths: ["README.md", "AGENTS.md", "docs/STATUS_CHECKLIST.md"],
        sourceEntityIds: [],
      }]),
      ...(activeBriefs.length ? [] : [{
        id: `${snapshotId}-gap-design-expansion`,
        severity: "important" as const,
        area: "documentation" as const,
        title: "No design-driven expansion brief yet",
        recommendation: "Create at least one expansion brief from reviewed design documentation before extending a specific repo area.",
        relatedPaths: ["docs/architecture", "docs/features"],
        sourceEntityIds: acceptedReviewIds.slice(0, 4),
      }]),
      ...(activePackages.length ? [] : [{
        id: `${snapshotId}-gap-delivery-package`,
        severity: "blocking" as const,
        area: "handoff" as const,
        title: "No Codex-ready delivery package yet",
        recommendation: "Generate a delivery package so repo work has an explicit file manifest, validation plan and rollback plan.",
        relatedPaths: plannedFiles.slice(0, 6),
        sourceEntityIds: acceptedReviewIds.slice(0, 4),
      }]),
      ...(activePlans.length ? [] : [{
        id: `${snapshotId}-gap-work-plan`,
        severity: "important" as const,
        area: "implementation" as const,
        title: "No sequenced repo work plan yet",
        recommendation: "Generate a work plan to decide which repo package should be executed first and what should wait.",
        relatedPaths: plannedFiles.slice(0, 6),
        sourceEntityIds: [],
      }]),
      ...(validationCommands.length ? [] : [{
        id: `${snapshotId}-gap-validation`,
        severity: "important" as const,
        area: "validation" as const,
        title: "Validation strategy is not explicit",
        recommendation: "Add validation commands to delivery packages and work plans before execution.",
        relatedPaths: ["package.json", "scripts/"],
        sourceEntityIds: [],
      }]),
      ...skillGaps.map((gap) => ({
        id: `${snapshotId}-gap-skill-${gap.skillId}`,
        severity: "important" as const,
        area: "validation" as const,
        title: gap.title,
        recommendation: gap.recommendation,
        relatedPaths: gap.relatedPaths,
        sourceEntityIds: [],
        relatedSkillIds: [gap.skillId],
      })),
      ...intakeGaps.map((gap) => ({
        id: `${snapshotId}-${gap.id}`,
        severity: gap.severity,
        area: gap.area === "testing" ? "validation" as const : gap.area === "runtime" || gap.area === "ci" ? "implementation" as const : gap.area === "backend" || gap.area === "frontend" || gap.area === "geospatial" || gap.area === "database" ? "implementation" as const : gap.area,
        title: `Imported repo gap: ${gap.title}`,
        recommendation: `${gap.suggestedAction} Source intake: ${gap.sourceIntakeId}.`,
        relatedPaths: gap.suggestedFiles,
        sourceEntityIds: [gap.sourceIntakeId, gap.id],
        relatedSkillIds: gap.linkedSkillIds,
      })),
    ];
    const snapshot: RepoStateSnapshot = {
      id: snapshotId,
      projectId,
      title: `${project.name} repo state snapshot`,
      summary: `Current ProjectBrain-derived repository state: ${plannedFiles.length} planned/imported files, ${knownDirectories.length} directories, ${activeIntakes.length} repository ${activeIntakes.length === 1 ? "intake" : "intakes"} and ${gaps.length} open repo gaps. Imported entries are evidence, not live disk truth.`,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      status: "current",
      inventorySource: "projectbrain-derived",
      repositoryProfile: Array.from(new Set([
        ...(project.firstRun?.repoFolders ?? []).map((folder) => `folder:${folder}`),
        ...activeBlueprints.flatMap((blueprint) => blueprint.stackProfile),
        ...activeIntakes.flatMap((intake) => intake.detectedStack.map((item) => `imported-stack:${item}`)),
        ...activeIntakes.flatMap((intake) => intake.detectedConfigFiles.slice(0, 6).map((item) => `imported-config:${item}`)),
        ...activeSkills.map((skill) => `skill:${skill.id}`),
        `${activeIntakes.length} repository intakes`,
        `${activePackages.length} delivery packages`,
        `${activePlans.length} work plans`,
      ])).slice(0, 20),
      knownRootFiles,
      knownDirectories,
      plannedFiles,
      touchedAreas,
      gaps,
      nextRecommendedActions: [
        gaps.find((gap) => gap.severity === "blocking")?.recommendation ?? "Open the recommended work-plan package and execute one bounded repo pass.",
        "Refresh this repo state snapshot after every meaningful repo delivery package or Codex build pass.",
        "Keep new design documentation linked to expansion briefs before it changes files.",
      ],
      validationCommands,
      handoffNotes: [
        "Use this snapshot to prevent Codex from guessing repository structure.",
        "Treat planned files as a target map, not proof that files already exist on disk.",
        "After a real build pass, compare changed files against this snapshot and refresh Repo Builder.",
      ],
      linkedBlueprintIds: activeBlueprints.map((blueprint) => blueprint.id),
      linkedExpansionBriefIds: activeBriefs.map((brief) => brief.id),
      linkedDeliveryPackageIds: activePackages.map((deliveryPackage) => deliveryPackage.id),
      linkedWorkPlanIds: activePlans.map((plan) => plan.id),
      linkedRepositoryIntakeIds: activeIntakes.map((intake) => intake.id),
      attribution: { createdBy: "chatgpt", approvalState: "pending" },
    };
    const nextSnapshots = existing
      ? (project.repoStateSnapshots ?? []).map((item) => item.id === snapshotId ? snapshot : item)
      : [snapshot, ...(project.repoStateSnapshots ?? []).map((item) => item.status === "current" ? { ...item, status: "superseded" as const, updatedAt: now } : item)];
    const persisted = updateProject({
      ...project,
      repoStateSnapshots: nextSnapshots,
      starterOperatingLog: [
        ...(project.starterOperatingLog ?? []),
        {
          id: `log-${snapshotId}-${now}`,
          projectId,
          timestamp: now,
          type: "project update",
          title: existing ? "Repo state snapshot refreshed" : "Repo state snapshot generated",
          summary: `${snapshot.title} records ${snapshot.plannedFiles.length} planned/imported files, ${snapshot.knownDirectories.length} directories, ${activeIntakes.length} repository intakes, ${activeSkills.length} active Codex skills and ${snapshot.gaps.length} repo gaps.`,
          linkedEntityIds: [snapshotId, ...snapshot.linkedBlueprintIds, ...snapshot.linkedExpansionBriefIds, ...snapshot.linkedDeliveryPackageIds, ...snapshot.linkedWorkPlanIds, ...(snapshot.linkedRepositoryIntakeIds ?? []), ...activeSkills.map((skill) => skill.id)],
          source: "Repo Builder",
        },
      ],
    });
    if (persisted === false) return undefined;
    return snapshot;
  };


  return { generateRepoStateSnapshot };
};
