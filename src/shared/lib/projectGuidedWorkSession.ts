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
    label: "Open de aanbevolen route",
    detail: `Ga naar ${step.route} en houd de projectcontext intact.`,
  },
  {
    id: "complete-work",
    label: "Voltooi het eigenlijke werkitem",
    detail: step.description,
  },
  {
    id: "capture-proof",
    label: "Leg bewijs vast voordat je verdergaat",
    detail: step.proof,
  },
  {
    id: "record-outcome",
    label: "Leg het resultaat vast in ProjectBrain",
    detail: "Gebruik beoordeling, overdracht, uitvoeringsresultaat, geschiedenis of runtimebewijs zodat de volgende sessie zonder gissen kan hervatten.",
  },
  {
    id: "decide-next-step",
    label: "Controleer de volgende optimale stap opnieuw",
    detail: "Ga terug naar de werkruimte of Uitvoeringscyclus en bevestig dat de volgende aanbeveling veranderd of nu klaar is.",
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
    evidence.trim() || "Nog geen bewijsnotitie vastgelegd.",
    "",
    `## Validation commands`,
    ...session.validationCommands.map((command) => `- ${command}`),
  ].join("\n");
};
