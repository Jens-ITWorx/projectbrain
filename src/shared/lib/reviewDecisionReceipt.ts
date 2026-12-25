import type {
  GuidedWorkSessionEvidence,
  ID,
  ReviewDecisionReceiptAction,
  ReviewDecisionReceiptMode,
  ReviewDecisionReceiptRecord,
  ReviewDecisionReceiptRoute,
  ReviewQueueItem,
} from "@/shared/lib/model";
import { guidedSessionHistoryLink } from "@/shared/lib/evidenceRouting";

export type {
  ReviewDecisionReceiptAction,
  ReviewDecisionReceiptMode,
  ReviewDecisionReceiptRoute,
};

export type ReviewDecisionReceipt = ReviewDecisionReceiptRecord;

type BuildReviewDecisionReceiptInput = {
  projectId: ID;
  item: ReviewQueueItem;
  action: ReviewDecisionReceiptAction;
  decisionDetail?: string;
  mode: ReviewDecisionReceiptMode;
  guidedSession?: GuidedWorkSessionEvidence;
  backendMessages?: string[];
  materializedTruthId?: ID;
  projectUpdateId?: ID;
  appliedProjectUpdateId?: ID;
  initiativeFeatureId?: ID;
};

export type ReviewActionClarity = {
  action: ReviewDecisionReceiptAction;
  label: string;
  outcome: string;
  persistence: string;
  truthImpact: string;
  receiptImpact: string;
  historyImpact: string;
  riskLevel: "low" | "medium" | "high";
  warning: string;
  requiresInput?: string;
};

const decisionStatusLabel: Record<ReviewDecisionReceiptAction, string> = {
  Accept: "Accepted",
  Edit: "Bewerkt, nog steeds beoordelingsgebonden",
  Reject: "Rejected",
  Merge: "Merged",
  Convert: "Converted",
};

const actionCreatesTruth = (action: ReviewDecisionReceiptAction) =>
  action === "Accept" || action === "Merge" || action === "Convert";

const areaForReviewType = (item: ReviewQueueItem) => {
  if (item.type.includes("feature") || item.type === "initiative") return "Functiekaart";
  if (item.type.includes("bug")) return "Bugs";
  if (item.type.includes("task")) return "Tasks";
  if (item.type.includes("decision")) return "Decisions";
  if (item.type.includes("memory")) return "Geheugenregels";
  if (item.type.includes("documentation")) return "Documentation";
  if (item.type.includes("architecture")) return "Architecture";
  if (item.type.includes("risk")) return "Risks";
  if (item.type.includes("question")) return "Open vragen";
  if (item.type.includes("assumption")) return "Assumptions";
  return "Projectkennis";
};

const confidenceLabelFor = (item: ReviewQueueItem) => {
  if (item.confidence >= 85 && item.evidenceStrength === "verified") return "Hoge zekerheid, gecontroleerd bewijs";
  if (item.confidence >= 75 && (item.evidenceStrength === "strong" || item.evidenceStrength === "verified")) return "Sterke zekerheid";
  if (item.confidence >= 60) return "Gemiddelde zekerheid";
  return "Sterker bewijs nodig";
};

const riskNoteFor = (action: ReviewDecisionReceiptAction, item: ReviewQueueItem) => {
  if (action === "Reject") return "Afgewezen items blijven buiten de vastgestelde projectkennis en mogen de implementatie niet sturen.";
  if (action === "Edit") return "Bewerkte items hebben nog beoordelingsdiscipline nodig voordat ze als duurzame projectkennis gelden.";
  if (item.verificationState !== "verified") return "Beslissing vastgelegd, maar controleer het verificatiebewijs nog voordat je op de release vertrouwt.";
  return "De beslissing heeft genoeg verificatiecontext voor de volgende operator om met een duidelijk auditspoor door te gaan.";
};

const unique = (items: string[]) => Array.from(new Set(items.filter(Boolean)));

export const reviewDecisionReceiptHistoryEntryId = (receiptId: ID) => `decision-receipt:${receiptId}`;

export const reviewDecisionReceiptHistoryLink = (projectId: ID, receiptId: ID) =>
  `/projects/${projectId}/history?entryId=${encodeURIComponent(reviewDecisionReceiptHistoryEntryId(receiptId))}`;

export const buildReviewActionClarity = ({
  item,
  action,
  mode,
  guidedSession,
}: {
  item: ReviewQueueItem;
  action: ReviewDecisionReceiptAction;
  mode: ReviewDecisionReceiptMode;
  guidedSession?: GuidedWorkSessionEvidence;
}): ReviewActionClarity => {
  const affectedArea = areaForReviewType(item);
  const persistence =
    mode === "real-backend"
      ? "Stuurt de beslissing naar de Fastify-backend, laadt de live beoordelingsgegevens opnieuw en bewaart een lokaal ontvangstbewijs voor herstel door de operator."
      : "Werkt het browserlokale project- en runtimegeheugen bij en bewaart een lokaal ontvangstbewijs voor herstel door de operator.";
  const historyImpact = guidedSession
    ? "Het ontvangstbewijs wordt opgeslagen in de projectgeschiedenis en de gekoppelde afsluiting en routering van het begeleide bewijs wordt bijgewerkt."
    : "Het ontvangstbewijs wordt opgeslagen in de projectgeschiedenis als beslissingsbewijs.";
  const verificationWarning =
    item.verificationState === "verified"
      ? "Verificatie is gemarkeerd als geverifieerd."
      : `Verificatie is ${item.verificationState}; controleer het bewijs voordat je dit als releasebewijs behandelt.`;

  if (action === "Accept") {
    return {
      action,
      label: "Accepteren",
      outcome: `Keurt dit item goed en laat het vastgestelde projectkennis worden voor ${affectedArea}.`,
      persistence,
      truthImpact: `Kan vastgestelde projectkennis en vervolgupdates van het project aanmaken voor ${affectedArea}.`,
      receiptImpact: "Maakt een ontvangstbewijs met goedkeuring, bewijssterkte, verificatiestatus en de volgende veilige actie.",
      historyImpact,
      riskLevel: item.verificationState === "verified" ? "low" : "medium",
      warning: verificationWarning,
    };
  }

  if (action === "Edit") {
    return {
      action,
      label: "Bewerken",
      outcome: "Houdt de suggestie beoordelingsgebonden en bewaart het bewerkte concept van de beoordelaar.",
      persistence,
      truthImpact: "Maakt nog geen vastgestelde projectkennis; beoordelingsdiscipline blijft nodig voordat implementatie erop vertrouwt.",
      receiptImpact: "Maakt een ontvangstbewijs dat de bewerking uitlegt en het item buiten duurzame projectkennis houdt.",
      historyImpact,
      riskLevel: "medium",
      warning: "Gebruik dit wanneer de richting nuttig is maar de huidige formulering niet veilig genoeg is om goed te keuren.",
      requiresInput: "Concept bewerken",
    };
  }

  if (action === "Reject") {
    return {
      action,
      label: "Afwijzen",
      outcome: "Sluit dit item uit van vastgestelde projectkennis.",
      persistence,
      truthImpact: "Uit dit item mag geen vastgestelde projectkennis of projectupdate ontstaan.",
      receiptImpact: "Maakt een auditbewijs dat laat zien waarom het item de implementatie niet mag sturen.",
      historyImpact,
      riskLevel: "low",
      warning: "Afgewezen items blijven nuttig als auditcontext, maar mogen geen implementatiescope worden.",
    };
  }

  if (action === "Merge") {
    return {
      action,
      label: "Samenvoegen",
      outcome: "Keurt het nuttige deel goed en voegt het samen met bestaande projectkennis.",
      persistence,
      truthImpact: `Kan bestaande ${affectedArea} context bijwerken in plaats van een apart nieuw item te maken.`,
      receiptImpact: "Maakt een ontvangstbewijs met het samenvoegdoel en het bewijsspoor.",
      historyImpact,
      riskLevel: item.verificationState === "verified" ? "low" : "medium",
      warning: "Bevestig dat het samenvoegdoel het juiste bestaande projectobject is voordat je op Samenvoegen drukt.",
      requiresInput: "Samenvoegdoel",
    };
  }

  return {
    action,
    label: "Omzetten",
    outcome: "Zet de beoordeelde suggestie om in een concreet projectartefact.",
    persistence,
    truthImpact: `Kan dit item omzetten in een uitvoerbaar artefact voor ${affectedArea}.`,
    receiptImpact: "Maakt een ontvangstbewijs met het omzetdoel en de volgende veilige actie.",
    historyImpact,
    riskLevel: item.verificationState === "verified" ? "low" : "medium",
    warning: "Gebruik Omzetten alleen wanneer het type doelartefact past bij het werk dat de volgende operator moet uitvoeren.",
    requiresInput: "Omzetdoel",
  };
};

export const buildReviewDecisionReceipt = ({
  projectId,
  item,
  action,
  decisionDetail,
  mode,
  guidedSession,
  backendMessages = [],
  materializedTruthId,
  projectUpdateId,
  appliedProjectUpdateId,
  initiativeFeatureId,
}: BuildReviewDecisionReceiptInput): ReviewDecisionReceipt => {
  const createdAt = new Date().toISOString();
  const receiptId = `receipt-${item.id}-${Date.now()}`;
  const statusLabel = decisionStatusLabel[action];
  const affectedArea = areaForReviewType(item);
  const detail = decisionDetail?.trim();
  const localOrBackend =
    mode === "real-backend"
      ? "Opgeslagen via de Fastify-backend."
      : "Vastgelegd in het browserlokale runtime- en projectgeheugen.";

  const stateDelta = [
    `Status in Beoordelingen: ${statusLabel}.`,
    localOrBackend,
    actionCreatesTruth(action)
      ? `Kan vastgestelde projectkennis bijwerken voor ${affectedArea}.`
      : action === "Reject"
        ? "Uit dit item mag geen vastgestelde projectkennis of projectupdate ontstaan."
        : "Nog geen vastgestelde projectkennis gemaakt; het item blijft beoordelingsgebonden.",
    materializedTruthId ? `Vastgestelde projectkennis gemaakt: ${materializedTruthId}.` : "",
    projectUpdateId ? `Projectupdate voorbereid: ${projectUpdateId}.` : "",
    appliedProjectUpdateId ? `Projectupdate toegepast: ${appliedProjectUpdateId}.` : "",
    initiativeFeatureId ? `Functiekaart bijgewerkt via synchronisatie van de opdracht: ${initiativeFeatureId}.` : "",
    guidedSession
      ? `Gekoppelde afsluiting van begeleid bewijs bijgewerkt vanuit Beoordelingen: ${guidedSession.title}.`
      : "",
  ];

  const proofTrail = [
    `Item in Beoordelingen: ${item.id}.`,
    `Bron: ${item.source}.`,
    `Bewijssterkte: ${item.evidenceStrength}; verificatie: ${item.verificationState}.`,
    detail ? `Detail van de beoordelaar: ${detail}.` : "",
    guidedSession ? `Record van begeleid bewijs: ${guidedSession.id}.` : "",
    ...backendMessages.filter(Boolean).map((message) => `Backend: ${message}`),
  ];

  const nextStep = actionCreatesTruth(action)
    ? "Ga verder vanuit de bijgewerkte projecttoestand: beoordeel vastgestelde projectkennis en bepaal dan de volgende actie in de Uitvoeringscyclus of Repositorybouwer."
    : action === "Reject"
      ? "Ga terug naar de wachtrij of geschiedenis en kies het volgende item dat veilig vastgestelde projectkennis kan worden."
      : "Rond de bewerking af, beoordeel het item opnieuw en keur het pas goed, voeg het samen of zet het om als het bewijs goed genoeg is.";

  const routes: ReviewDecisionReceiptRoute[] = [
    { label: "Review Queue", route: `/projects/${projectId}/review-queue?reviewItemId=${encodeURIComponent(item.id)}`, intent: "continue" },
    { label: "Werkruimte", route: `/projects/${projectId}/workspace`, intent: "continue" },
    { label: "Uitvoeringscyclus", route: `/projects/${projectId}/build-loop`, intent: "execute" },
    { label: "Projectgeschiedenis", route: reviewDecisionReceiptHistoryLink(projectId, receiptId), intent: "audit" },
    ...(guidedSession ? [{ label: "Begeleid bewijs", route: guidedSessionHistoryLink(projectId, guidedSession.id), intent: "audit" as const }] : []),
    ...(initiativeFeatureId ? [{ label: "Functiekaart", route: `/projects/${projectId}/features`, intent: "shape" as const }] : []),
  ];

  return {
    id: receiptId,
    projectId,
    createdAt,
    mode,
    action,
    reviewItemId: item.id,
    reviewTitle: item.title,
    statusLabel,
    summary: `${statusLabel}: ${item.title}`,
    affectedAreas: unique([affectedArea, guidedSession ? "Projectgeschiedenis" : "", initiativeFeatureId ? "Functiekaart" : ""]),
    stateDelta: unique(stateDelta),
    proofTrail: unique(proofTrail),
    nextStep,
    routes,
    confidenceLabel: confidenceLabelFor(item),
    riskNote: riskNoteFor(action, item),
  };
};

export const formatReviewDecisionReceiptMarkdown = (receipt: ReviewDecisionReceipt) => [
  `# Review Decision Receipt`,
  ``,
  `Decision: ${receipt.statusLabel}`,
  `Beoordelingsitem: ${receipt.reviewTitle}`,
  `Beoordelingsitem-ID: ${receipt.reviewItemId}`,
  `Mode: ${receipt.mode}`,
  `Created: ${receipt.createdAt}`,
  ``,
  `## What changed`,
  ...receipt.stateDelta.map((item) => `- ${item}`),
  ``,
  `## Affected areas`,
  ...receipt.affectedAreas.map((item) => `- ${item}`),
  ``,
  `## Proof trail`,
  ...receipt.proofTrail.map((item) => `- ${item}`),
  ``,
  `## Next safe action`,
  receipt.nextStep,
  ``,
  `## Routes`,
  ...receipt.routes.map((route) => `- ${route.label}: ${route.route}`),
].join("\n");
