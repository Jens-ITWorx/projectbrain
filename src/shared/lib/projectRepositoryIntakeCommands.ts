import type { Project, RepoDeliveryPackage, RepoExpansionBrief, RepositoryGap, RepositoryImportMode, RepositoryIntake } from "./model";
import { getActiveProjectSkills } from "./codexSkills";
import { createRepositoryIntake } from "./repositoryIntake";

type ExpansionInput = {
  expansionType: "validation-hardening" | "design-expansion";
  targetArea: string;
  sourceEntityIds: string[];
  objective: string;
  linkedRepositoryIntakeIds: string[];
  linkedRepositoryGapIds: string[];
  suggestedFiles: string[];
  skillIds: string[];
};

type DeliveryInput = {
  packageType: "validation-pass" | "expansion-handoff";
  targetArea: string;
  linkedRepositoryIntakeIds: string[];
  linkedRepositoryGapIds: string[];
  suggestedFiles: string[];
  gapSummary: string;
  skillIds: string[];
};

type Dependencies = {
  findProject: (projectId: string) => Project | undefined;
  updateProject: (project: Project) => void | boolean;
  generateExpansionBrief: (projectId: string, input: ExpansionInput) => RepoExpansionBrief | undefined;
  generateDeliveryPackage: (projectId: string, input: DeliveryInput) => RepoDeliveryPackage | undefined;
  now?: () => string;
};

type IntakeInput = { title?: string; rawInput: string; sourceType?: RepositoryImportMode; notes?: string };

export const createProjectRepositoryIntakeCommands = ({ findProject, updateProject, generateExpansionBrief, generateDeliveryPackage, now: clock = () => new Date().toISOString() }: Dependencies) => {
  const saveRepositoryIntake = (projectId: string, input: IntakeInput) => {
    const project = findProject(projectId);
    if (!project || !input.rawInput.trim()) return undefined;
    const intake = createRepositoryIntake(project, { ...input, rawInput: input.rawInput.trim() }, getActiveProjectSkills(project));
    const now = clock();
    const persisted = updateProject({ ...project, repositoryIntakes: [intake, ...(project.repositoryIntakes ?? [])], starterOperatingLog: [...(project.starterOperatingLog ?? []), {
      id: `log-${intake.id}-${now}`, projectId, timestamp: now, type: "project update", title: "Repository intake analyzed",
      summary: `${intake.title} imported ${intake.parsedEntries.length} entries, detected ${intake.detectedStack.join(", ") || "no strong stack signal"} and found ${intake.gaps.length} repo gaps. Treat as imported evidence, not live disk truth.`,
      linkedEntityIds: [intake.id, ...intake.linkedSkillIds], source: "Repo Builder",
    }] });
    if (persisted === false) return undefined;
    return intake;
  };

  const findRepositoryGap = (project: Project, intakeId: string, gapId: string): { intake: RepositoryIntake; gap: RepositoryGap } | undefined => {
    const intake = project.repositoryIntakes?.find((item) => item.id === intakeId && item.status !== "archived");
    const gap = intake?.gaps.find((item) => item.id === gapId);
    return intake && gap ? { intake, gap } : undefined;
  };

  const createRepoExpansionFromGap = (projectId: string, intakeId: string, gapId: string) => {
    const project = findProject(projectId);
    const match = project ? findRepositoryGap(project, intakeId, gapId) : undefined;
    if (!project || !match?.gap.canCreateExpansionBrief) return undefined;
    return generateExpansionBrief(projectId, {
      expansionType: match.gap.area === "testing" || match.gap.area === "runtime" ? "validation-hardening" : "design-expansion",
      targetArea: match.gap.area, sourceEntityIds: [intakeId, gapId],
      objective: `${match.gap.suggestedAction} Imported repo evidence: ${match.intake.title}. Gap: ${match.gap.description}`,
      linkedRepositoryIntakeIds: [intakeId], linkedRepositoryGapIds: [gapId], suggestedFiles: match.gap.suggestedFiles, skillIds: match.gap.linkedSkillIds,
    });
  };

  const createRepoDeliveryPackageFromGap = (projectId: string, intakeId: string, gapId: string) => {
    const project = findProject(projectId);
    const match = project ? findRepositoryGap(project, intakeId, gapId) : undefined;
    if (!project || !match?.gap.canCreateDeliveryPackage) return undefined;
    const deliveryPackage = generateDeliveryPackage(projectId, {
      packageType: match.gap.area === "testing" || match.gap.area === "runtime" ? "validation-pass" : "expansion-handoff",
      targetArea: match.gap.area, linkedRepositoryIntakeIds: [intakeId], linkedRepositoryGapIds: [gapId],
      suggestedFiles: match.gap.suggestedFiles, gapSummary: `${match.gap.title}: ${match.gap.description}`, skillIds: match.gap.linkedSkillIds,
    });
    return deliveryPackage ? { ...deliveryPackage, title: `${match.gap.title} delivery package` } : undefined;
  };

  return { saveRepositoryIntake, createRepoExpansionFromGap, createRepoDeliveryPackageFromGap };
};
