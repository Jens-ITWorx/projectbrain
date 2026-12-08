import type { AutoModeItem, AutoModePhase, AutoModeState } from "@/shared/api/autonomyApi";

export const autoModeStatusLabel: Record<AutoModeState["status"], string> = {
  off: "Uit",
  waiting_roadmap: "Roadmap nodig",
  running: "Klaar voor uitvoering",
  blocked: "Geblokkeerd",
  completed: "Roadmap voltooid",
};

export const autoModePhaseLabel: Record<AutoModePhase["status"], string> = {
  pending: "Wachtend",
  active: "Klaar",
  brainstorming: "Aan het brainstormen",
  executing: "Aan het uitvoeren",
  validating: "Aan het valideren",
  completed: "Voltooid",
  blocked: "Geblokkeerd",
};

export const autoModeItemLabel: Record<AutoModeItem["status"], string> = {
  pending: "Wachtend",
  in_progress: "In uitvoering",
  completed: "Voltooid",
  blocked: "Geblokkeerd",
};

const workKindLabel = {
  brainstorm: "Brainstormronde",
  implement: "Werkitem uitvoeren",
  validate_phase: "Fase valideren",
} as const;

export type AutoModeOperationalState = {
  label: string;
  headline: string;
  detail: string;
  tone: "neutral" | "active" | "blocked" | "complete" | "retry";
};

export const getAutoModeOperationalState = (state: AutoModeState): AutoModeOperationalState => {
  if (!state.enabled || state.status === "off") {
    return { label: "Uit", headline: "Auto Mode is uitgeschakeld", detail: "De roadmap en voortgang blijven bewaard. Schakel Auto in om nieuw werk claimbaar te maken.", tone: "neutral" };
  }
  if (state.status === "waiting_roadmap" || !state.roadmap) {
    return { label: "Roadmap nodig", headline: "Nog geen autonome taken", detail: "Geef ProjectBrain een opdracht of importeer een roadmap. Auto blijft ingeschakeld.", tone: "neutral" };
  }
  if (state.status === "blocked" || state.blocker) {
    if (state.blocker?.kind === "retryable") {
      const retryAt = state.blocker.retryAt ? new Date(state.blocker.retryAt).toLocaleString("nl-BE") : undefined;
      return { label: "Herstel gepland", headline: "ProjectBrain probeert dit automatisch opnieuw", detail: `${state.blocker.reason}${retryAt ? ` Volgende poging vanaf ${retryAt}.` : ""}`, tone: "retry" };
    }
    return { label: "Jouw beslissing nodig", headline: "Menselijke beslissing of toegang nodig", detail: state.blocker?.reason ?? "De autonome loop kan niet veilig verder zonder menselijke input.", tone: "blocked" };
  }
  if (state.status === "completed" || state.roadmap.status === "completed") {
    return { label: "Voltooid", headline: "De volledige roadmap is afgerond", detail: "Alle fases zijn uitgevoerd en gevalideerd.", tone: "complete" };
  }
  const executionItems = state.roadmap.phases.flatMap((phase) => phase.items)
    .filter((item) => item.scope !== "future" && item.scope !== "stretch");
  if (!executionItems.some((item) => item.status !== "completed")) {
    return { label: "Geen gepland werk", headline: "Er is geen Required- of Committed-werk klaar", detail: "Future- en Stretch-suggesties blijven zichtbaar als backlog en worden niet automatisch uitgevoerd.", tone: "neutral" };
  }
  if (executionItems.some((item) => item.status !== "completed" && item.waitingExternal)) {
    return { label: "Wacht op extern systeem", headline: "ProjectBrain wacht tot een externe afhankelijkheid terug is", detail: "Dit is geen menselijke blocker. De resterende opdracht blijft bewaard en wordt opnieuw planbaar zodra de afhankelijkheid reageert.", tone: "neutral" };
  }
  if (state.activeLease && Date.parse(state.activeLease.expiresAt) > Date.now()) {
    const phase = state.roadmap.phases.find((entry) => entry.id === state.activeLease?.phaseId);
    const item = state.activeLease.itemId ? phase?.items.find((entry) => entry.id === state.activeLease?.itemId) : undefined;
    return {
      label: "ProjectBrain werkt",
      headline: item?.title ?? phase?.title ?? workKindLabel[state.activeLease.kind],
      detail: `${workKindLabel[state.activeLease.kind]} is actief. Technische leasegegevens zijn beschikbaar in de diagnoseweergave.`,
      tone: "active",
    };
  }
  return {
    label: "Klaar voor uitvoering",
    headline: "Werk staat veilig in de wachtrij",
    detail: "Auto is ingeschakeld. Uitvoering start zodra een geplande ChatGPT-uitvoerder dit project claimt; een ontbrekende uitvoerder is een operationele toestand, geen menselijke blocker.",
    tone: "neutral",
  };
};
