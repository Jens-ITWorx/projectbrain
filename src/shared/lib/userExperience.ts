import type { FeatureDelivery, FeatureDeliverySpec } from "@/shared/lib/featureDeliveryModel";
import type { UserWorkState } from "@/shared/lib/productLanguage";
import { userWorkStateCopy } from "@/shared/lib/productLanguage";
import { canonicalLifecycleForDelivery, type CanonicalLifecycle } from "@/shared/lib/canonicalLifecycle";

export type DelegationMode = "advise" | "prepare" | "autonomous" | "maximum";
export type PolicyDecision = "AUTO_ALLOWED" | "AUTO_ALLOWED_WITH_AUDIT" | "USER_DECISION_REQUIRED" | "BLOCKED";

export type DelegationPolicy = {
  mode: DelegationMode;
  label: string;
  summary: string;
  lowRisk: PolicyDecision;
  mediumRisk: PolicyDecision;
  highRisk: PolicyDecision;
  destructive: PolicyDecision;
};

export const delegationPolicies: Record<DelegationMode, DelegationPolicy> = {
  advise: {
    mode: "advise",
    label: "Adviseren",
    summary: "ProjectBrain onderzoekt en adviseert, maar voert geen repositorywijzigingen uit.",
    lowRisk: "USER_DECISION_REQUIRED",
    mediumRisk: "USER_DECISION_REQUIRED",
    highRisk: "USER_DECISION_REQUIRED",
    destructive: "BLOCKED",
  },
  prepare: {
    mode: "prepare",
    label: "Voorbereiden",
    summary: "ProjectBrain onderzoekt en maakt uitvoerbare plannen, maar start repositorywerk pas na jouw keuze.",
    lowRisk: "USER_DECISION_REQUIRED",
    mediumRisk: "USER_DECISION_REQUIRED",
    highRisk: "USER_DECISION_REQUIRED",
    destructive: "BLOCKED",
  },
  autonomous: {
    mode: "autonomous",
    label: "Autonoom uitvoeren",
    summary: "ProjectBrain voert normale, reversibele wijzigingen zelfstandig uit en onderbreekt alleen voor echte risico- of productbeslissingen.",
    lowRisk: "AUTO_ALLOWED",
    mediumRisk: "AUTO_ALLOWED_WITH_AUDIT",
    highRisk: "USER_DECISION_REQUIRED",
    destructive: "USER_DECISION_REQUIRED",
  },
  maximum: {
    mode: "maximum",
    label: "Maximale autonomie",
    summary: "ProjectBrain werkt zelfstandig binnen de ingestelde veiligheidsgrenzen en onderbreekt alleen wanneer uitvoering niet veilig of verantwoord kan worden afgeleid.",
    lowRisk: "AUTO_ALLOWED",
    mediumRisk: "AUTO_ALLOWED",
    highRisk: "AUTO_ALLOWED_WITH_AUDIT",
    destructive: "USER_DECISION_REQUIRED",
  },
};

export const defaultDelegationMode: DelegationMode = "autonomous";

export type UserWorkPresentation = {
  state: UserWorkState;
  lifecycle: CanonicalLifecycle;
  label: string;
  headline: string;
  description: string;
  phase: string;
  progress?: number;
  userActionRequired: boolean;
  technicalStatus: FeatureDeliverySpec["status"];
};

const phaseFor = (status: FeatureDeliverySpec["status"]) => {
  if (status === "draft" || status === "awaiting_approval" || status === "approved") return "Voorbereiden";
  if (status === "executing") return "Uitvoeren";
  if (status === "validating" || status === "pull_request_open" || status === "merged") return "Controleren";
  if (status === "verified" || status === "released") return "Opleveren";
  return "Geblokkeerd";
};

const progressFor = (status: FeatureDeliverySpec["status"]) => ({
  draft: 10,
  awaiting_approval: 20,
  approved: 30,
  executing: 55,
  validating: 75,
  pull_request_open: 85,
  merged: 92,
  verified: 100,
  released: 100,
  blocked: 0,
  failed: 0,
  cancelled: 0,
  superseded: 0,
})[status];

export const getDeliveryUserPresentation = (delivery: FeatureDelivery): UserWorkPresentation => {
  const status = delivery.spec.status;
  const lifecycle = canonicalLifecycleForDelivery(delivery);
  const state: UserWorkState = lifecycle === "done"
    ? "ready"
    : lifecycle === "needs_user"
      ? "needs_user"
      : lifecycle === "waiting"
        ? "waiting_external"
        : lifecycle === "failed"
          ? "blocked"
          : "working";

  const copy = userWorkStateCopy[state];
  const label = lifecycle === "ready" ? "Klaar voor uitvoering" : copy.label;
  const headline = lifecycle === "done"
    ? `${delivery.title} is afgerond.`
    : lifecycle === "ready"
      ? `${delivery.title} staat klaar voor de volgende uitvoeringsstap.`
      : state === "needs_user"
      ? `ProjectBrain heeft jouw keuze nodig voor ${delivery.title}.`
      : state === "blocked"
        ? `${delivery.title} kan momenteel niet veilig verder.`
        : state === "waiting_external"
          ? `${delivery.title} wordt extern gecontroleerd.`
          : `ProjectBrain werkt aan ${delivery.title}.`;

  const description = lifecycle === "ready"
    ? "De opdracht is opgeslagen en wacht op de volgende veilige uitvoeringsstap."
    : state === "working"
    ? "Je hoeft niets te doen. ProjectBrain werkt binnen de afgesproken scope verder en legt bewijs van de uitvoering vast."
    : copy.description;

  return {
    state,
    lifecycle,
    label,
    headline,
    description,
    phase: phaseFor(status),
    progress: progressFor(status),
    userActionRequired: state === "needs_user",
    technicalStatus: status,
  };
};

export type CapabilityPresentationInput = {
  projectDataReady: boolean;
  connectorReady: boolean;
  repositoryLinked: boolean;
  repositoryWritable?: boolean;
  validationReady?: boolean;
  deploymentReady?: boolean;
};

export type CapabilityPresentation = {
  canAnalyze: boolean;
  canModify: boolean;
  canDeliver: boolean;
  canDeploy: boolean;
  headline: string;
  detail: string;
};

export const getCapabilityPresentation = (input: CapabilityPresentationInput): CapabilityPresentation => {
  const canAnalyze = input.projectDataReady && input.connectorReady && input.repositoryLinked;
  const canModify = canAnalyze && input.repositoryWritable === true;
  const canDeliver = canModify && input.validationReady === true;
  const canDeploy = canDeliver && input.deploymentReady === true;

  if (canDeliver) {
    return {
      canAnalyze,
      canModify,
      canDeliver,
      canDeploy,
      headline: "ProjectBrain kan dit project zelfstandig beheren.",
      detail: canDeploy
        ? "Analyse, repositorywijzigingen, validatie en deployment zijn aantoonbaar beschikbaar."
        : "Analyse, repositorywijzigingen en validatie zijn aantoonbaar beschikbaar. Deployment wordt alleen gebruikt wanneer de huidige opdracht dat vereist.",
    };
  }

  if (canAnalyze) {
    return {
      canAnalyze,
      canModify,
      canDeliver,
      canDeploy,
      headline: canModify ? "ProjectBrain kan dit project lezen en wijzigen." : "ProjectBrain kan dit project analyseren.",
      detail: canModify
        ? "Repositoryschrijftoegang is bevestigd; volledige automatische validatie is nog niet apart bewezen."
        : "ProjectBrain kan de code lezen en adviseren, maar niet zelfstandig repositorywijzigingen schrijven.",
    };
  }

  return {
    canAnalyze,
    canModify,
    canDeliver,
    canDeploy,
    headline: "ProjectBrain mist nog een noodzakelijke projectverbinding.",
    detail: "Projectdata, AI-integratie en repositorytoegang moeten operationeel zijn voordat autonome uitvoering kan starten.",
  };
};
