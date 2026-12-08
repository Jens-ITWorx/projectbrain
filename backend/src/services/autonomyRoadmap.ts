import { randomUUID } from "node:crypto";
import type { AutonomyRoadmap, AutonomyRoadmapPhase } from "../repositories/autonomyRepository.js";
const slug = (value: string) => value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 56) || "item";
const itemId = (phaseIndex: number, title: string, itemIndex: number) => `p${phaseIndex + 1}-${slug(title)}-${itemIndex + 1}`;
const phaseId = (phaseIndex: number, title: string) => `phase-${phaseIndex + 1}-${slug(title)}`;
const nowIso = () => new Date().toISOString();
const parseTask = (line: string): { title: string; completed: boolean } | undefined => {
  const checkbox = line.match(/^\s*[-*+]\s+\[([ xX])\]\s+(.+?)\s*$/);
  if (checkbox) return { title: checkbox[2].trim(), completed: checkbox[1].toLowerCase() === "x" };
  const bullet = line.match(/^\s*[-*+]\s+(.+?)\s*$/);
  if (bullet) return { title: bullet[1].trim(), completed: false };
  const numbered = line.match(/^\s*\d+[.)]\s+(.+?)\s*$/);
  if (numbered) return { title: numbered[1].trim(), completed: false };
  return undefined;
};

export const parseRoadmapMarkdown = (markdown: string, explicitTitle?: string): AutonomyRoadmap => {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const h1 = lines.find((line) => /^#\s+/.test(line))?.replace(/^#\s+/, "").trim();
  const parsed: Array<{ title: string; objectiveLines: string[]; tasks: Array<{ title: string; completed: boolean }> }> = [];
  let current: { title: string; objectiveLines: string[]; tasks: Array<{ title: string; completed: boolean }> } | undefined;
  const ensureCurrent = () => {
    if (!current) { current = { title: "Execution", objectiveLines: [], tasks: [] }; parsed.push(current); }
    return current;
  };
  for (const line of lines) {
    const heading = line.match(/^#{2,6}\s+(.+?)\s*$/);
    if (heading) { current = { title: heading[1].trim(), objectiveLines: [], tasks: [] }; parsed.push(current); continue; }
    if (/^#\s+/.test(line)) continue;
    const task = parseTask(line);
    if (task) { ensureCurrent().tasks.push(task); continue; }
    const text = line.trim();
    if (text && current) current.objectiveLines.push(text);
  }
  if (!parsed.length) ensureCurrent();
  const phases: AutonomyRoadmapPhase[] = parsed.map((phase, pIndex) => ({
    id: phaseId(pIndex, phase.title), title: phase.title,
    objective: phase.objectiveLines.join(" ").trim() || phase.title,
    status: pIndex === 0 ? "active" : "pending", brainstormIterations: 0, brainstormConverged: false, validationFailures: 0,
    items: phase.tasks.map((task, tIndex) => ({ id: itemId(pIndex, task.title, tIndex), title: task.title, source: "roadmap", createdAt: nowIso(), status: task.completed ? "completed" : "pending", attempts: 0 })),
  }));
  return { id: `roadmap-${randomUUID()}`, title: explicitTitle?.trim() || h1 || "Project roadmap", sourceMarkdown: markdown, status: "active", currentPhaseIndex: 0, phases, importedAt: nowIso() };
};

