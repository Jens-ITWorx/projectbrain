import type { CanonicalLifecycle } from "@projectbrain/contracts";
import type { AutoModeState } from "@/shared/api/autonomyApi";
import type { FeatureDelivery } from "@/shared/lib/featureDeliveryModel";

export type { CanonicalLifecycle } from "@projectbrain/contracts";

export const canonicalLifecycleCopy: Record<CanonicalLifecycle, { label: string; description: string }> = {
  ready: {
    label: "Klaar voor werk",
    description: "Er is geen actieve blokkade; de volgende opdracht kan veilig worden opgepakt.",
  },
  running: {
    label: "ProjectBrain werkt",
    description: "ProjectBrain voert de huidige opdracht binnen de afgesproken grenzen uit.",
  },
  waiting: {
    label: "Wacht op extern systeem",
    description: "ProjectBrain wacht op een externe controle, build, repository- of deploymentstap.",
  },
  needs_user: {
    label: "Jouw beslissing nodig",
    description: "ProjectBrain heeft een inhoudelijke keuze, toestemming of toegang van jou nodig.",
  },
  recovering: {
    label: "Automatisch herstel",
    description: "Een technisch probleem wordt binnen de ingestelde grenzen automatisch opnieuw geprobeerd.",
  },
  failed: {
    label: "Kan niet verder",
    description: "ProjectBrain kan niet verantwoord verder zonder een nieuwe opdracht of oplossing van de blokkade.",
  },
  done: {
    label: "Klaar",
    description: "De opdracht is afgerond en het resultaat is beschikbaar.",
  },
};

const isPendingApproval = (delivery: FeatureDelivery) =>
  delivery.spec.status === "awaiting_approval" && delivery.approvalState === "pending";

export const canonicalLifecycleForDelivery = (delivery: FeatureDelivery): CanonicalLifecycle => {
  const status = delivery.spec.status;
  if (status === "verified" || status === "released") return "done";
  if (isPendingApproval(delivery)) return "needs_user";
  if (status === "executing") return "running";
  if (status === "validating" || status === "pull_request_open" || status === "merged") return "waiting";
  if (status === "blocked" || status === "failed" || status === "cancelled" || status === "superseded") return "failed";
  return "ready";
};

const hasActiveLease = (state: AutoModeState, now: number) =>
  Boolean(state.activeLease && Date.parse(state.activeLease.expiresAt) > now);

const hasOpenRoadmapWork = (state: AutoModeState) =>
  Boolean(state.roadmap?.phases.some((phase) => phase.items.some((item) =>
    item.status !== "completed" && item.scope !== "future" && item.scope !== "stretch",
  )));

export const canonicalLifecycleForAutonomy = (state: AutoModeState, now = Date.now()): CanonicalLifecycle => {
  if (state.blocker?.kind === "human") return "needs_user";
  if (state.blocker?.kind === "retryable" && state.enabled) return "recovering";
  if (hasActiveLease(state, now) && state.enabled) return "running";
  if (state.status === "completed" || state.roadmap?.status === "completed") return "done";
  if (state.status === "blocked") return "failed";
  return "ready";
};

export const hasAutonomyWork = (state: AutoModeState) => hasOpenRoadmapWork(state);
