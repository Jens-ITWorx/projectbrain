import type { Project } from "@/shared/lib/model";
import { getProjectOperatingStep, type ProjectOperatingStep } from "@/shared/lib/projectOperatingStep";

export type GuidedWorkSessionChecklistItem = {
  id: string;
  label: string;
  detail: string;
};

export type GuidedWorkSession = {
  title: string;
  objective: string;
  route: string;
  phaseLabel: string;
  sourceLabel: string;
  proof: string;
  checklist: GuidedWorkSessionChecklistItem[];
  validationCommands: string[];
};

const checklistForStep = (step: ProjectOperatingStep): GuidedWorkSessionChecklistItem[] => [
  {
    id: "open-route",
    label: "Open the recommended route",
    detail: `Go to ${step.route} and keep the project context intact.`,
  },
  {
    id: "complete-work",
    label: "Complete the actual work item",
    detail: step.description,
  },
  {
    id: "capture-proof",
    label: "Capture proof before moving on",
    detail: step.proof,
  },
  {
    id: "record-outcome",
    label: "Record the outcome in ProjectBrain",
    detail: "Use review, handoff, execution feedback, history or runtime evidence so the next session can resume without guesswork.",
  },
  {
    id: "decide-next-step",
    label: "Re-check the next optimal step",
    detail: "Return to Workspace or Build Loop and confirm the next recommendation changed or is now ready.",
  },
];

export const getGuidedWorkSession = (project: Project): GuidedWorkSession => {
  const step = getProjectOperatingStep(project);
  return {
    title: step.label,
    objective: step.rationale,
    route: step.route,
    phaseLabel: step.phaseLabel,
    sourceLabel: step.sourceLabel,
    proof: step.proof,
    checklist: checklistForStep(step),
    validationCommands: step.validationCommands.slice(0, 4),
  };
};

export const formatGuidedWorkSessionMarkdown = (project: Project, evidence: string, completedItemIds: string[] = []) => {
  const session = getGuidedWorkSession(project);
  const completed = new Set(completedItemIds);
  return [
    `# Guided Work Session - ${project.name}`,
    "",
    `## Next optimal step`,
    `- Action: ${session.title}`,
    `- Route: ${session.route}`,
    `- Phase: ${session.phaseLabel}`,
    `- Source: ${session.sourceLabel}`,
    "",
    `## Why now`,
    session.objective,
    "",
    `## Checklist`,
    ...session.checklist.map((item) => `- [${completed.has(item.id) ? "x" : " "}] ${item.label}: ${item.detail}`),
    "",
    `## Proof to move on`,
    session.proof,
    "",
    `## Evidence note`,
    evidence.trim() || "No evidence note captured yet.",
    "",
    `## Validation commands`,
    ...session.validationCommands.map((command) => `- ${command}`),
  ].join("\n");
};
