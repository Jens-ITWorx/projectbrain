import type { Project, RepoWorkPlan } from "./model";
import { getActiveProjectSkills } from "./codexSkills";

export type RepoWorkPlanInput = { scope?: RepoWorkPlan["scope"]; deliveryPackageIds?: string[]; expansionBriefIds?: string[] };
type Dependencies = { findProject: (projectId: string) => Project | undefined; updateProject: (project: Project) => void | boolean; now?: () => string };

export const createProjectRepoWorkPlanCommands = ({ findProject, updateProject, now: clock = () => new Date().toISOString() }: Dependencies) => {
  const generateRepoWorkPlan = (projectId: string, input: RepoWorkPlanInput = {}) => {
    const project = findProject(projectId);
    if (!project) return undefined;
    const now = clock();
    const activePackages = (project.repoDeliveryPackages ?? []).filter((deliveryPackage) => deliveryPackage.status !== "archived");
    const selectedPackages = (input.deliveryPackageIds?.length
      ? activePackages.filter((deliveryPackage) => input.deliveryPackageIds?.includes(deliveryPackage.id))
      : activePackages).slice(0, 6);
    const activeBriefs = (project.repoExpansionBriefs ?? []).filter((brief) => brief.status !== "archived");
    const selectedBriefs = (input.expansionBriefIds?.length
      ? activeBriefs.filter((brief) => input.expansionBriefIds?.includes(brief.id))
      : activeBriefs).slice(0, 6);
    const fallbackTarget = project.firstRun?.firstSlice || project.workspaceState?.primaryObjective || project.name;
    const scope = input.scope ?? (selectedPackages.some((deliveryPackage) => deliveryPackage.packageType === "validation-pass") ? "release-hardening" : selectedBriefs.length ? "design-driven-expansion" : "initial-repo-build");
    const planId = `repo-work-plan-${projectId}-${scope}`;
    const existing = project.repoWorkPlans?.find((plan) => plan.id === planId);
    const activeSkills = getActiveProjectSkills(project);
    const defaultSkillIds = activeSkills.map((skill) => skill.id);
    const packageItems = selectedPackages.flatMap((deliveryPackage, packageIndex) => {
      const phase = deliveryPackage.packageType === "foundation-handoff" ? "foundation" as const : deliveryPackage.packageType === "validation-pass" ? "validation" as const : "implementation" as const;
      const files = deliveryPackage.fileManifest.map((file) => file.path);
      return [
        {
          id: `${planId}-package-${deliveryPackage.id}`,
          title: `${packageIndex + 1}. Execute ${deliveryPackage.title}`,
          phase,
          targetArea: deliveryPackage.targetArea,
          priority: packageIndex === 0 ? "critical" as const : "high" as const,
          status: deliveryPackage.status === "ready" || deliveryPackage.status === "exported" ? "ready" as const : "blocked" as const,
          linkedDeliveryPackageId: deliveryPackage.id,
          linkedExpansionBriefId: deliveryPackage.linkedExpansionBriefId,
          filePaths: files.slice(0, 10),
          acceptanceChecks: deliveryPackage.handoffChecklist,
          validationCommands: deliveryPackage.validationCommands,
          notes: [
            `Package type: ${deliveryPackage.packageType}.`,
            `Work only inside the package boundary for ${deliveryPackage.targetArea}.`,
            deliveryPackage.linkedExpansionBriefId ? `Expansion brief: ${deliveryPackage.linkedExpansionBriefId}.` : "No expansion brief linked; treat as foundation or validation package.",
          ],
          skillIds: deliveryPackage.skillIds ?? defaultSkillIds,
        },
      ];
    });
    const briefItems = selectedBriefs
      .filter((brief) => !packageItems.some((item) => item.linkedExpansionBriefId === brief.id))
      .map((brief, index) => ({
        id: `${planId}-brief-${brief.id}`,
        title: `Package ${brief.title}`,
        phase: brief.expansionType === "validation-hardening" ? "validation" as const : "design-expansion" as const,
        targetArea: brief.targetArea,
        priority: index === 0 && packageItems.length === 0 ? "high" as const : "medium" as const,
        status: brief.status === "review-ready" || brief.status === "approved" ? "ready" as const : "blocked" as const,
        linkedExpansionBriefId: brief.id,
        filePaths: brief.repositoryChanges.map((change) => change.path).slice(0, 10),
        acceptanceChecks: brief.acceptanceChecks,
        validationCommands: brief.validationCommands,
        notes: [
          `Expansion mode: ${brief.expansionType}.`,
          "Generate a delivery package before implementation if this item has no linked package yet.",
        ],
        skillIds: brief.skillIds ?? defaultSkillIds,
      }));
    const roadmapItems = [...packageItems, ...briefItems];
    const effectiveItems = roadmapItems.length ? roadmapItems : [
      {
        id: `${planId}-bootstrap`,
        title: "Create the first repo foundation package",
        phase: "foundation" as const,
        targetArea: fallbackTarget,
        priority: "critical" as const,
        status: "blocked" as const,
        filePaths: ["README.md", "AGENTS.md", "docs/STATUS_CHECKLIST.md"],
        acceptanceChecks: ["A foundation blueprint exists.", "A delivery package exists before Codex starts coding."],
        validationCommands: ["pnpm run audit:repo-builder"],
        notes: ["Generate a foundation blueprint and delivery package first."],
        skillIds: defaultSkillIds,
      },
    ];
    const recommendedNext = selectedPackages.find((deliveryPackage) => deliveryPackage.status === "ready") ?? selectedPackages[0];
    const validationStrategy = Array.from(new Set([...effectiveItems.flatMap((item) => item.validationCommands), ...activeSkills.flatMap((skill) => skill.validationCommands), "pnpm run audit:skills"])).slice(0, 10);
    const plan: RepoWorkPlan = {
      id: planId,
      projectId,
      title: `${project.name} repo work plan`,
      summary: `A sequenced repo-builder roadmap for ${project.name}: ${effectiveItems.length} repo work items across foundation, design expansion, implementation, validation and handoff phases.`,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      status: effectiveItems.some((item) => item.status === "ready") ? "active" : "draft",
      scope,
      sourceDeliveryPackageIds: selectedPackages.map((deliveryPackage) => deliveryPackage.id),
      sourceExpansionBriefIds: selectedBriefs.map((brief) => brief.id),
      roadmapItems: effectiveItems,
      recommendedNextPackageId: recommendedNext?.id,
      codexBatchPlan: effectiveItems.map((item, index) => `${index + 1}. ${item.title}: ${item.filePaths.length ? item.filePaths.join(", ") : "no files listed yet"}`),
      validationStrategy,
      handoffSequence: [
        "Open the recommended delivery package first.",
        "Copy its Codex prompt into the build session.",
        "After implementation, record changed files and validation results in Build Journal or History.",
        "Refresh Repo Builder before starting the next roadmap item.",
      ],
      skillIds: defaultSkillIds,
      attribution: { createdBy: "chatgpt", approvalState: "pending" },
    };
    const nextPlans = existing
      ? (project.repoWorkPlans ?? []).map((item) => item.id === planId ? plan : item)
      : [plan, ...(project.repoWorkPlans ?? [])];
    const persisted = updateProject({
      ...project,
      repoWorkPlans: nextPlans,
      starterOperatingLog: [
        ...(project.starterOperatingLog ?? []),
        {
          id: `log-${planId}-${now}`,
          projectId,
          timestamp: now,
          type: "project update",
          title: existing ? "Repo work plan refreshed" : "Repo work plan generated",
          summary: `${plan.title} contains ${plan.roadmapItems.length} sequenced repo work items, ${defaultSkillIds.length} Codex skills and ${plan.validationStrategy.length} validation commands.`,
          linkedEntityIds: [planId, ...plan.sourceDeliveryPackageIds, ...plan.sourceExpansionBriefIds, ...defaultSkillIds],
          source: "Repo Builder",
        },
      ],
    });
    if (persisted === false) return undefined;
    return plan;
  };

  return { generateRepoWorkPlan };
};
