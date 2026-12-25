import type { Project } from "@/shared/lib/model";
import { getGuidedSessionRoutingState } from "@/shared/lib/evidenceRouting";
import { reviewDecisionReceiptHistoryLink } from "@/shared/lib/reviewDecisionReceipt";
import {
  getProjectReleaseReadiness,
  releaseOperatorSmokeCommand,
  releaseValidationCommands,
  type ReleaseGateStatus,
} from "@/shared/lib/releaseReadiness";

export type ReleaseEvidenceLaneStatus = "ready" | "watch" | "blocked";

export interface ReleaseEvidenceLaneItem {
  id: string;
  label: string;
  detail: string;
  status: ReleaseEvidenceLaneStatus;
  route: string;
  routeContext: string;
  metric: string;
  actionLabel: string;
  actionDetail: string;
}

export interface ReleaseEvidenceLane {
  verdict: "ready" | "watch" | "blocked";
  verdictLabel: string;
  summary: string;
  items: ReleaseEvidenceLaneItem[];
  validationCommands: string[];
}

const toLaneStatus = (status: ReleaseGateStatus): ReleaseEvidenceLaneStatus => {
  if (status === "pass") return "ready";
  if (status === "block") return "blocked";
  return "watch";
};

const compactList = (items: string[], fallback: string) => {
  const unique = Array.from(new Set(items.filter(Boolean)));
  if (!unique.length) return fallback;
  return unique.slice(0, 3).join(", ");
};

export const buildReleaseEvidenceLane = (project: Project): ReleaseEvidenceLane => {
  const readiness = getProjectReleaseReadiness(project);
  const latestReceipt = project.reviewDecisionReceipts?.[0];
  const releaseProofSessions = (project.guidedWorkSessions ?? []).filter(
    (session) => getGuidedSessionRoutingState(session) === "release-proof",
  );
  const followUpSessions = (project.guidedWorkSessions ?? []).filter(
    (session) => getGuidedSessionRoutingState(session) === "review-follow-up",
  );
  const acceptedFeedback = (project.codexExecutionFeedback ?? []).filter(
    (feedback) => !feedback.archived && feedback.evidenceStatus === "accepted",
  );
  const openFeedback = (project.codexExecutionFeedback ?? []).filter(
    (feedback) => !feedback.archived && ["draft", "needs-review"].includes(feedback.evidenceStatus),
  );
  const activeSessionPacks = (project.codexSessionPacks ?? []).filter((pack) => !pack.archived);
  const activeHandoffs = (project.codexHandoffs ?? []).filter((handoff) => !handoff.archived);
  const activeValidationCommands = Array.from(new Set([
    ...releaseValidationCommands,
    ...activeSessionPacks.flatMap((pack) => pack.validationPlan.requiredCommands),
    ...activeHandoffs.flatMap((handoff) => handoff.validationMatrix.map((item) => item.command)),
  ]));

  const items: ReleaseEvidenceLaneItem[] = [
    {
      id: "decision-receipts",
      label: "Beoordelingsbeslissingen",
      detail: latestReceipt
        ? `Latest: ${latestReceipt.summary}`
        : "Nog geen opgeslagen ontvangstbewijs van een beslissing in Beoordelingen.",
      status: latestReceipt ? "ready" : "watch",
      route: latestReceipt
        ? reviewDecisionReceiptHistoryLink(project.id, latestReceipt.id)
        : `/projects/${project.id}/review-queue`,
      routeContext: latestReceipt ? "Exact opgeslagen ontvangstbewijs in Geschiedenis" : "Poort voor projectkennis in Beoordelingen",
      metric: `${project.reviewDecisionReceipts?.length ?? 0} ${(project.reviewDecisionReceipts?.length ?? 0) === 1 ? "receipt" : "receipts"}`,
      actionLabel: latestReceipt ? "Laatste ontvangstbewijs openen" : "Openstaande beslissingen beoordelen",
      actionDetail: latestReceipt
        ? "Open het opgeslagen beslissingsbewijs opnieuw voordat je de uitkomst als releasebewijs gebruikt."
        : "Keur kandidaten goed, bewerk, voeg samen, zet om of wijs af voordat je ze als vastgestelde projectkennis behandelt.",
    },
    {
      id: "release-proof",
      label: "Releasebewijs",
      detail: releaseProofSessions.length
        ? compactList(releaseProofSessions.map((session) => session.title), "Goedgekeurd begeleid bewijs is beschikbaar.")
        : followUpSessions.length
          ? "Er is begeleid bewijs, maar de opvolging van de beoordeling moet nog worden afgerond."
          : "Er is nog geen begeleid bewijs als releasebewijs goedgekeurd.",
      status: releaseProofSessions.length ? "ready" : followUpSessions.length ? "blocked" : "watch",
      route: followUpSessions.length
        ? `/projects/${project.id}/review-queue?reviewItemId=${encodeURIComponent(followUpSessions[0].routedEntityIds?.[0] ?? followUpSessions[0].id)}`
        : `/projects/${project.id}/history?proofFilter=release-proof`,
      routeContext: followUpSessions.length ? "Doorgestuurde opvolging in Beoordelingen" : "Filter voor releasebewijs in Geschiedenis",
      metric: `${releaseProofSessions.length} ${releaseProofSessions.length === 1 ? "bewijsitem" : "bewijsitems"}`,
      actionLabel: releaseProofSessions.length ? "Releasebewijs bekijken" : followUpSessions.length ? "Opvolging van bewijs afhandelen" : "Releasebewijs vastleggen",
      actionDetail: releaseProofSessions.length
        ? "Open Geschiedenis en bekijk het goedgekeurde begeleide bewijs voordat je verdergaat."
        : followUpSessions.length
          ? "Sluit de doorgestuurde opvolging in Beoordelingen af zodat het bewijs releasebewijs kan worden."
          : "Voer een begeleide werksessie uit en sla bewijs op voordat je dit project voor een release gebruikt.",
    },
    {
      id: "execution-feedback",
      label: "Uitvoeringsresultaat",
      detail: acceptedFeedback.length
        ? compactList(acceptedFeedback.map((feedback) => feedback.title), "Er is goedgekeurd uitvoeringsresultaat.")
        : openFeedback.length
          ? "Er is uitvoeringsresultaat, maar het moet beoordeeld worden voordat het releasebewijs is."
          : "Er is geen goedgekeurd uitvoeringsresultaat vastgelegd.",
      status: acceptedFeedback.length ? "ready" : openFeedback.length ? "blocked" : "watch",
      route: acceptedFeedback.length
        ? `/projects/${project.id}/execution-feedback?feedbackId=${encodeURIComponent(acceptedFeedback[0].id)}&evidenceStatus=accepted`
        : openFeedback.length
          ? `/projects/${project.id}/execution-feedback?feedbackId=${encodeURIComponent(openFeedback[0].id)}&evidenceStatus=${encodeURIComponent(openFeedback[0].evidenceStatus)}`
          : `/projects/${project.id}/execution-feedback?intent=capture`,
      routeContext: acceptedFeedback.length ? "Goedgekeurd uitvoeringsbewijs" : openFeedback.length ? "Beoordeling van uitvoeringsresultaat openen" : "Uitvoeringsresultaat vastleggen",
      metric: `${acceptedFeedback.length} accepted`,
      actionLabel: acceptedFeedback.length ? "Goedgekeurde feedback bekijken" : openFeedback.length ? "Uitvoeringsresultaat beoordelen" : "Uitvoeringsresultaat vastleggen",
      actionDetail: acceptedFeedback.length
        ? "Open het goedgekeurde Codex-uitvoerbewijs en bevestig dat openstaande problemen begrepen zijn."
        : openFeedback.length
          ? "Beoordeel openstaande feedback voordat ze de huidige projecttoestand kan ondersteunen."
          : "Plak of importeer de uitvoer na de volgende buildronde.",
    },
    {
      id: "validation-evidence",
      label: "Controlebewijs",
      detail: `Verwachte releasecontrole: ${activeValidationCommands.slice(0, 4).join(", ")}.`,
      status: readiness.blockingGates.length ? "blocked" : readiness.watchGates.length ? "watch" : "ready",
      route: `/projects/${project.id}/build-loop#validation-evidence`,
      routeContext: "Controlebewijs van de Uitvoeringscyclus",
      metric: `${activeValidationCommands.length} ${activeValidationCommands.length === 1 ? "commando" : "commando's"}`,
      actionLabel: readiness.blockingGates.length ? "Blokkerende controle herstellen" : readiness.watchGates.length ? "Controleset uitvoeren" : "Controle actueel houden",
      actionDetail: readiness.blockingGates.length
        ? "Open de Uitvoeringscyclus en los blokkades op voordat je controle als releasebewijs behandelt."
        : readiness.watchGates.length
          ? "Voer de genoemde commando's uit en leg het resultaat vast in Geschiedenis of uitvoeringsresultaat."
          : "Voer de controle opnieuw uit na de volgende wijziging in code of configuratie.",
    },
    {
      id: "operator-browser-proof",
      label: "Browserbewijs van de operator",
      detail: "De click-through van de releasebewijsstrook en het herstel van het beslissingsbewijs moeten beide slagen op de gedeployde URL.",
      status: "watch",
      route: `/projects/${project.id}/runtime#release-evidence`,
      routeContext: "Checklist voor releasebewijs van het systeem",
      metric: "2 browserbewijzen",
      actionLabel: "Operatorsmoketest uitvoeren",
      actionDetail: `Voer ${releaseOperatorSmokeCommand} uit en leg de PASS-uitvoer vast als releasebewijs voordat je tagt.`,
    },
    {
      id: "release-gates",
      label: "Releasepoorten",
      detail: readiness.blockingGates.length
        ? compactList(readiness.blockingGates.map((gate) => gate.label), "Blokkerende poorten vragen aandacht.")
        : readiness.watchGates.length
          ? compactList(readiness.watchGates.map((gate) => gate.label), "Poorten onder toezicht vragen aandacht.")
          : "De releasepoorten van het project lopen op schema.",
      status: toLaneStatus(readiness.verdict === "release-track" ? "pass" : readiness.verdict === "blocked" ? "block" : "watch"),
      route: `/projects/${project.id}/build-loop#release-gates`,
      routeContext: "RC-releasepoort van de Uitvoeringscyclus",
      metric: `${readiness.score}%`,
      actionLabel: readiness.blockingGates.length ? "Blokkerende poorten openen" : readiness.watchGates.length ? "Poorten onder toezicht beoordelen" : "Gecontroleerde levering voortzetten",
      actionDetail: readiness.blockingGates.length
        ? "Open de Uitvoeringscyclus en werk de blokkerende releasepoorten af, te beginnen met de grootste impact."
        : readiness.watchGates.length
          ? "Beoordeel de poorten onder toezicht en bepaal of je ze herstelt, uitstelt of documenteert."
          : "Ga door met de volgende gecontroleerde build- of releasestap.",
    },
  ];

  const blockedCount = items.filter((item) => item.status === "blocked").length;
  const watchCount = items.filter((item) => item.status === "watch").length;
  const readyCount = items.filter((item) => item.status === "ready").length;
  const verdict: ReleaseEvidenceLane["verdict"] = blockedCount ? "blocked" : watchCount ? "watch" : "ready";

  return {
    verdict,
    verdictLabel: verdict === "ready" ? "Bewijs gereed" : verdict === "blocked" ? "Bewijs geblokkeerd" : "Bewijs onder toezicht",
    summary: `${readyCount} gereed, ${watchCount} onder toezicht, ${blockedCount} geblokkeerde bewijssignalen.`,
    items,
    validationCommands: activeValidationCommands,
  };
};
