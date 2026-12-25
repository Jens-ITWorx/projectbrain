import type { FeatureDelivery } from "@/shared/lib/featureDeliveryModel";

export type DeliveryLineTone = "system" | "human" | "signal" | "done" | "idle";

export type DeliveryLineStage = {
  id: string;
  label: string;
  /** Number of deliveries at this station. Omit for a single-item chain (project view). */
  count?: number;
  detail: string;
  tone: DeliveryLineTone;
  /** Work is actually moving at this station. */
  live?: boolean;
  /** Current position (single-item chain). */
  current?: boolean;
  /** Text for the position, e.g. "nu" or "gereed". */
  marker?: string;
};

export type DeliveryStatus = FeatureDelivery["spec"]["status"];

type StageDefinition = { id: string; label: string; detail: string; tone: DeliveryLineTone; statuses: DeliveryStatus[] };

/** Statuses in which something is really being done. Queued, merge and proof are waiting time. */
export const activeDeliveryStatuses: DeliveryStatus[] = ["executing", "validating"];

const statusDetail: Partial<Record<DeliveryStatus, string>> = {
  draft: "Het plan wordt nog uitgewerkt.",
  awaiting_approval: "Dit plan vraagt jouw akkoord.",
  approved: "Goedgekeurd; wacht op een uitvoerder.",
  executing: "De uitvoerder bouwt op een eigen werkbranch.",
  validating: "Controles draaien op exact deze versie.",
  pull_request_open: "Wacht op merge volgens het beleid.",
  merged: "Samengevoegd; het bewijs ontbreekt nog.",
  verified: "Geverifieerd met bewijs.",
  released: "Uitgebracht met bewijs.",
};

/**
 * The stations, shared by the Netkaart and the project line, in order. Every delivery status belongs to exactly
 * one stage or to one of the two side states (stuck, closed), so portfolio
 * counts always add up to the total number of deliveries.
 */
export const deliveryStageDefinitions: StageDefinition[] = [
  { id: "approval", label: "Akkoord", detail: "Veilig werk keurt het beleid zelf goed; alleen een hoog risico vraagt jouw akkoord.", tone: "system", statuses: ["draft", "awaiting_approval"] },
  { id: "execution", label: "Uitvoering", detail: "In de wachtrij of in uitvoering op een eigen werkbranch.", tone: "system", statuses: ["approved", "executing"] },
  { id: "validation", label: "Validatie", detail: "Controles draaien op exact deze versie.", tone: "system", statuses: ["validating"] },
  { id: "review", label: "Pull request", detail: "Wijziging staat klaar voor merge volgens beleid.", tone: "system", statuses: ["pull_request_open"] },
  { id: "merged", label: "Gemerged", detail: "Samengevoegd; verificatiebewijs ontbreekt nog.", tone: "system", statuses: ["merged"] },
  { id: "proven", label: "Bewezen", detail: "Geverifieerd of uitgebracht met bewijs.", tone: "done", statuses: ["verified", "released"] },
];
export const stuckDeliveryStatuses: DeliveryStatus[] = ["blocked", "failed"];
export const closedDeliveryStatuses: DeliveryStatus[] = ["cancelled", "superseded"];

export const portfolioDeliveryStages = (byStatus: Record<string, number>) => {
  const count = (statuses: DeliveryStatus[]) => statuses.reduce((total, status) => total + (byStatus[status] ?? 0), 0);
  const stages: DeliveryLineStage[] = deliveryStageDefinitions.map((stage) => {
    const stageCount = count(stage.statuses);
    return { id: stage.id, label: stage.label, detail: stage.detail, tone: stage.tone, count: stageCount, live: count(stage.statuses.filter((status) => activeDeliveryStatuses.includes(status))) > 0 };
  });
  const stuck = count(stuckDeliveryStatuses);
  const closed = count(closedDeliveryStatuses);
  const total = Object.values(byStatus).reduce((sum, value) => sum + value, 0);
  return { stages, stuck, closed, total };
};

/** Position of one delivery on the line; blocked/failed keep the stage where work stopped, when known. */
export const singleDeliveryStages = (status: DeliveryStatus, haltedAt?: "execution" | "validation" | "review", recovering = false): DeliveryLineStage[] => {
  const stoppedAt: Partial<Record<DeliveryStatus, string>> = { blocked: haltedAt ?? "execution", failed: haltedAt ?? "execution", cancelled: "approval", superseded: "approval" };
  const currentId = deliveryStageDefinitions.find((stage) => stage.statuses.includes(status))?.id ?? stoppedAt[status] ?? "approval";
  const currentIndex = deliveryStageDefinitions.findIndex((stage) => stage.id === currentId);
  const stuck = stuckDeliveryStatuses.includes(status);
  return deliveryStageDefinitions.map((stage, index) => {
    const isCurrent = index === currentIndex;
    const done = index < currentIndex || (isCurrent && stage.id === "proven");
    return {
      id: stage.id,
      label: stage.label,
      detail: isCurrent && stuck ? recovering ? "Ging mis; ProjectBrain probeert opnieuw." : (status === "failed" ? "Mislukt in deze fase." : "Geblokkeerd in deze fase.") : isCurrent ? statusDetail[status] ?? stage.detail : stage.detail,
      tone: isCurrent ? (stuck && !recovering ? "signal" : status === "awaiting_approval" ? "human" : stage.tone) : done ? "done" : "idle",
      current: isCurrent,
      live: isCurrent && activeDeliveryStatuses.includes(status),
      marker: isCurrent ? (stuck ? recovering ? "herstelt" : (status === "failed" ? "mislukt" : "geblokkeerd") : done ? "gereed" : "nu") : done ? "gereed" : "",
    };
  });
};
