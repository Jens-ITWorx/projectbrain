import type { ProjectFilterMode } from "@/shared/lib/projectListView";

/**
 * One disjoint partition of projects by "who is at move". Every lens count,
 * the distribution line and the filtered list on the catalogue come from this
 * single classifier, so the numbers always add up to the project total.
 */
export type PortfolioLensState = Exclude<ProjectFilterMode, "all">;

export type LensClassifiable = {
  operatingState: { humanAttention: boolean; working: boolean; waiting?: boolean; tone: string };
};

export const classifyProjectLens = (item: LensClassifiable): PortfolioLensState => {
  if (item.operatingState.humanAttention) return "attention";
  if (item.operatingState.tone === "blocked") return "blocked";
  if (item.operatingState.working) return "working";
  if (item.operatingState.waiting) return "waiting";
  return "ready";
};

export const portfolioLensOrder: PortfolioLensState[] = ["attention", "blocked", "working", "waiting", "ready"];

export const portfolioLensLabels: Record<ProjectFilterMode, string> = {
  all: "Alle",
  attention: "Jouw aandacht",
  blocked: "Geblokkeerd",
  working: "ProjectBrain werkt",
  waiting: "Wacht of herstelt",
  ready: "In rust",
};

export const portfolioLensDescriptions: Record<PortfolioLensState, string> = {
  attention: "Projecten waar een beslissing van jou nodig is.",
  blocked: "Projecten die vastzitten op een fout of blokkade zonder dat jij hoeft te beslissen.",
  working: "Projecten waar ProjectBrain nu zelfstandig werk uitvoert.",
  waiting: "Projecten met werk in de wachtrij, in automatisch herstel of zonder recente voortgang.",
  ready: "Projecten zonder lopend werk: klaar voor een nieuwe opdracht.",
};

export const countByLens = <T extends LensClassifiable>(items: T[]) => {
  const counts: Record<ProjectFilterMode, number> = { all: items.length, attention: 0, blocked: 0, working: 0, waiting: 0, ready: 0 };
  for (const item of items) counts[classifyProjectLens(item)] += 1;
  return counts;
};

export const matchesLens = (item: LensClassifiable, lens: ProjectFilterMode) => lens === "all" || classifyProjectLens(item) === lens;

/** Interface-wide tone for the ambient layer, derived from the same counts. */
export const portfolioTone = (counts: Record<ProjectFilterMode, number>) => {
  if (counts.all === 0) return "idle" as const;
  if (counts.attention > 0) return "attention" as const;
  if (counts.blocked > 0) return "fault" as const;
  if (counts.working > 0) return "running" as const;
  if (counts.waiting > 0) return "waiting" as const;
  return "idle" as const;
};
