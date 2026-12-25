import type { PortfolioControlPlane } from "@/shared/api/portfolioTypes";
import type { SystemTone, ToneAction } from "@/shared/contexts/ExperienceContext";
import type { NetworkLine } from "@/shared/lib/networkMap";
import { getPortfolioHumanAttention } from "@/shared/lib/portfolioAttention";

export type PortfolioSystemStatus = { tone: SystemTone; action?: ToneAction; stuck: NetworkLine[]; youLines: NetworkLine[] };

const many = (count: number, one: string, more: string) => `${count} ${count === 1 ? one : more}`;

/**
 * The one answer to "what is the state of my portfolio" for the header status, Home and
 * the project list. A decision that waits for the owner comes first, then work that came
 * to a halt, then work in progress. Every tone leads somewhere you can act or look.
 */
export const portfolioSystemStatus = (controlPlane: PortfolioControlPlane, lines: NetworkLine[]): PortfolioSystemStatus => {
  const attention = getPortfolioHumanAttention(controlPlane.priorities ?? []);
  const youLines = lines.filter((line) => line.tone === "you");
  const stuck = lines.filter((line) => line.tone === "stuck");
  const first = attention.actions[0];
  if (first || youLines.length) {
    return { tone: "attention", stuck, youLines, action: first ? { label: first.label, route: first.route } : { label: `${youLines[0].name} wacht op jou`, route: youLines[0].route } };
  }
  if (stuck.length) return { tone: "fault", stuck, youLines, action: { label: `${many(stuck.length, "opdracht is", "opdrachten zijn")} vastgelopen`, route: "/projects?filter=blocked" } };
  if (lines.some((line) => line.tone === "moving")) return { tone: "running", stuck, youLines, action: { label: "Netkaart bekijken", route: "/portfolio" } };
  if (lines.length) return { tone: "waiting", stuck, youLines, action: { label: "Netkaart bekijken", route: "/portfolio" } };
  return { tone: "idle", stuck, youLines };
};
