import type { PortfolioControlPlane } from "@/shared/api/portfolioTypes";
import { deliveryStageDefinitions, type DeliveryStatus } from "@/shared/lib/deliveryStages";
import { getProjectIdFromPath } from "@/shared/lib/navigation";
import { projectRoutePath } from "@/shared/lib/routeRegistry";

/**
 * you: a person decides. stuck: really failed. moving: confirmed work right now.
 * holding: recovering or without progress, ProjectBrain handles it. waiting: queue, merge or proof.
 */
export type NetworkTone = "you" | "stuck" | "moving" | "holding" | "waiting";
export type NetworkLine = {
  projectId: string;
  name: string;
  /** What is being worked on. */
  work: string;
  /** Index into `deliveryStageDefinitions`. */
  station: number;
  status: string;
  tone: NetworkTone;
  route: string;
  updatedAt?: string;
};

/** Who has the next move at each station, in the order of the stations. */
export const stationOwners = ["Jij of het beleid", "Uitvoerder", "Controles", "Review", "Hoofdbranch", "Productie"] as const;

const stationOf = (id: string) => Math.max(0, deliveryStageDefinitions.findIndex((stage) => stage.id === id));
const statusText: Partial<Record<DeliveryStatus, { text: string; tone: NetworkTone }>> = {
  draft: { text: "concept", tone: "waiting" },
  awaiting_approval: { text: "wacht op jou", tone: "you" },
  approved: { text: "in wachtrij", tone: "waiting" },
  executing: { text: "wordt gebouwd", tone: "moving" },
  validating: { text: "controles lopen", tone: "moving" },
  pull_request_open: { text: "wacht op merge", tone: "waiting" },
  merged: { text: "wacht op bewijs", tone: "waiting" },
  blocked: { text: "geblokkeerd", tone: "stuck" },
  failed: { text: "mislukt", tone: "stuck" },
};
const urgency: Record<NetworkTone, number> = { you: 0, stuck: 1, moving: 2, holding: 3, waiting: 4 };

/**
 * Combines the delivery plan of each project with what the executor reports about
 * it. The plan decides the station. The executor can add that a project waits for a
 * person, recovers or stands still; when it works while the plan itself only waits,
 * the project is shown where the work is: at Uitvoering.
 */
/** After this long without any change, "being built" is no longer a fair description. */
export const QUIET_WORK_MS = 3 * 86_400_000;

export const buildNetworkLines = (controlPlane: PortfolioControlPlane, now = Date.now()): NetworkLine[] => {
  const visible = new Map(controlPlane.projects.map((project) => [project.id, project]));
  const lines = new Map<string, NetworkLine>();
  for (const item of controlPlane.deliveries.underway ?? []) {
    const status = item.status as DeliveryStatus;
    const presentation = statusText[status];
    const stage = item.stoppedAt ?? deliveryStageDefinitions.find((definition) => definition.statuses.includes(status))?.id ?? (presentation?.tone === "stuck" ? "execution" : undefined);
    if (!visible.has(item.projectId) || !presentation || !stage) continue;
    lines.set(item.projectId, { projectId: item.projectId, name: item.projectName, work: item.title, station: stationOf(stage), status: presentation.text, tone: presentation.tone, route: item.route, updatedAt: item.updatedAt });
  }
  const execution = stationOf("execution");
  const sections = controlPlane.sections;
  const running = new Set((sections?.running ?? []).map((item) => getProjectIdFromPath(item.route)));
  const overlay = (items: Array<{ summary: string; route: string }>, status: string, tone: NetworkTone) => {
    for (const item of items) {
      const projectId = getProjectIdFromPath(item.route);
      const name = projectId ? visible.get(projectId)?.name : undefined;
      if (!projectId || !name) continue;
      const line = lines.get(projectId);
      if (!line) lines.set(projectId, { projectId, name, work: item.summary, station: execution, status, tone, route: item.route });
      // Planned recovery and live execution outrank an old failure; missing progress does not.
      else if (urgency[tone] < urgency[line.tone] || (line.tone === "stuck" && status !== "geen voortgang")) {
        if (tone !== "moving") lines.set(projectId, { ...line, status, tone, ...(tone === "you" ? { route: item.route } : {}) });
        else lines.set(projectId, line.station === execution ? { ...line, status, tone } : { ...line, work: item.summary, station: execution, status, tone, route: item.route });
      }
    }
  };
  if (sections) {
    overlay(sections.running, "werkt eraan", "moving");
    overlay(sections.recovering, "herstelt zelf", "holding");
    overlay(sections.stalled, "geen voortgang", "holding");
    overlay(sections.needsYou, "wacht op jou", "you");
    // A plan that says "executing" while the executor reports no progress is not being built.
    for (const item of sections.stalled) {
      const projectId = getProjectIdFromPath(item.route);
      const line = projectId ? lines.get(projectId) : undefined;
      if (projectId && line?.tone === "moving" && !running.has(projectId)) lines.set(projectId, { ...line, status: "geen voortgang", tone: "holding" });
    }
  }
  // Work the plan calls active, but that nobody touched for days and no executor reports running.
  for (const [projectId, line] of lines) {
    const quietFor = line.updatedAt ? now - Date.parse(line.updatedAt) : 0;
    if (line.tone === "moving" && !running.has(projectId) && quietFor > QUIET_WORK_MS) lines.set(projectId, { ...line, status: "geen recente voortgang", tone: "holding" });
  }
  // A decision that waits outranks technical progress, also when it is about knowledge or a finding.
  for (const [projectId, line] of lines) {
    if (line.tone !== "you" && (visible.get(projectId)?.attentionCount ?? 0) > 0) lines.set(projectId, { ...line, status: "wacht op jou", tone: "you", route: projectRoutePath(projectId, "attention") });
  }
  return [...lines.values()].sort((left, right) => urgency[left.tone] - urgency[right.tone] || (right.updatedAt ?? "").localeCompare(left.updatedAt ?? "") || left.name.localeCompare(right.name));
};

/** Furthest along on top, so the lines never cross. */
export const orderForMap = (lines: NetworkLine[]) => [...lines].sort((left, right) => right.station - left.station || urgency[right.tone] - urgency[left.tone]);

const words = ["nul", "één", "twee", "drie", "vier", "vijf", "zes", "zeven", "acht", "negen", "tien", "elf", "twaalf"];
const inWords = (count: number) => words[count] ?? String(count);
/** Work that came to a halt is not "underway": it is counted apart, so the headline never overstates progress. */
export const networkHeadline = (underway: number, waitingForYou: number, stuck = 0, quiet = 0) => {
  const lead = underway === 0 ? (stuck || quiet ? "Niets is onderweg" : "Alle projecten zijn in rust") : underway === 1 ? "Eén project is onderweg" : `${inWords(underway)} projecten zijn onderweg`;
  const still = quiet === 0 ? "" : quiet === 1 ? ", één staat stil" : `, ${inWords(quiet)} staan stil`;
  const halted = stuck === 0 ? "" : stuck === 1 ? ", één is vastgelopen" : `, ${inWords(stuck)} zijn vastgelopen`;
  const tail = waitingForYou === 0 ? "" : waitingForYou === 1 ? ", één ding wacht op jou" : `, ${inWords(waitingForYou)} dingen wachten op jou`;
  return `${lead.charAt(0).toUpperCase()}${lead.slice(1)}${still}${halted}${tail}`;
};
