import type { Project } from "@/shared/lib/model";
import { getBuildLoopStatus } from "@/shared/lib/buildLoop";

export type ReleaseGateStatus = "pass" | "watch" | "block";

export type ReleaseReadinessGate = {
  id: string;
  label: string;
  detail: string;
  route: string;
  status: ReleaseGateStatus;
};

export type ProjectReleaseReadiness = {
  score: number;
  verdict: "release-track" | "watch" | "blocked";
  verdictLabel: string;
  gates: ReleaseReadinessGate[];
  blockingGates: ReleaseReadinessGate[];
  watchGates: ReleaseReadinessGate[];
  validationCommands: string[];
  towerCommands: string[];
};

const hasActive = <T extends { archived?: boolean; status?: string }>(items: T[] | undefined) =>
  (items ?? []).some((item) => !item.archived && item.status !== "archived");

const gateScore = (status: ReleaseGateStatus) => {
  if (status === "pass") return 100;
  if (status === "watch") return 55;
  return 0;
};

export const releaseValidationCommands = [
  "pnpm exec tsc --noEmit",
  "pnpm run lint",
  "pnpm run build",
  "pnpm run audit:all",
];

export const releaseOperatorSmokeCommand = "PROJECTBRAIN_SMOKE_URL=http://[tower-ip]:1209 pnpm run smoke:release-operator";

export const towerReleaseCommands = [
  "cd /mnt/pool/appdata/brain",
  "git pull --ff-only gitea main",
  "sh scripts/deploy-unraid-single.sh",
  releaseOperatorSmokeCommand,
  "curl -fsS http://[tower-ip]:1209/api/health",
  "curl -fsS http://[tower-ip]:1209/api/system/readiness",
];

export const getProjectReleaseReadiness = (project: Project): ProjectReleaseReadiness => {
  const buildLoop = getBuildLoopStatus(project);
  const activeSkills = buildLoop.skillCoverage.activeCount;
  const hasRepoShape =
    hasActive(project.repositoryIntakes) ||
    hasActive(project.repoBlueprints) ||
    hasActive(project.repoExpansionBriefs) ||
    hasActive(project.repoStateSnapshots);
  const hasDeliveryBoundary =
    hasActive(project.repoDeliveryPackages) ||
    (project.codexHandoffs ?? []).some((handoff) => !handoff.archived);
  const hasSessionPack = (project.codexSessionPacks ?? []).some((pack) => !pack.archived);
  const hasAcceptedFeedback = (project.codexExecutionFeedback ?? []).some(
    (feedback) => !feedback.archived && feedback.evidenceStatus === "accepted",
  );
  const hasOpenFeedback = (project.codexExecutionFeedback ?? []).some(
    (feedback) => !feedback.archived && ["draft", "needs-review"].includes(feedback.evidenceStatus),
  );
  const highRisks = buildLoop.risks.filter((risk) => risk.level === "high");
  const mediumRisks = buildLoop.risks.filter((risk) => risk.level === "medium");

  const gates: ReleaseReadinessGate[] = [
    {
      id: "project-memory",
      label: "Projectgeheugen",
      detail: project.workspaceState?.primaryObjective
        ? "Werkruimte, DNA en actief doel zijn beschikbaar."
        : "Het doel van de werkruimte ontbreekt; open de werkruimte voordat je dit project als releaseklaar beschouwt.",
      route: `/projects/${project.id}/workspace`,
      status: project.workspaceState?.primaryObjective ? "pass" : "block",
    },
    {
      id: "skill-coverage",
      label: "Dekking door Codex-profielen",
      detail: activeSkills
        ? `${activeSkills} actieve profielen sturen het vormgeven van de repository, overdrachten en controle.`
        : "Er zijn geen actieve Codex-profielen ingesteld voor dit project.",
      route: `/projects/${project.id}/skills`,
      status: activeSkills ? "pass" : "watch",
    },
    {
      id: "repo-shape",
      label: "Repositoryvorm",
      detail: hasRepoShape
        ? "Er is repository-intake, een blauwdruk, uitbreidingsbriefing of bewijs van de repositorystatus."
        : "De Repositorybouwer heeft nog te weinig repositoryvorm vastgelegd.",
      route: `/projects/${project.id}/repo-builder`,
      status: hasRepoShape ? "pass" : "watch",
    },
    {
      id: "delivery-boundary",
      label: "Leveringsgrens",
      detail: hasDeliveryBoundary
        ? "Een leveringspakket of Codex-overdracht is beschikbaar als gecontroleerde uitvoeringsgrens."
        : "Er is nog geen leveringspakket of Codex-overdracht.",
      route: `/projects/${project.id}/repo-builder`,
      status: hasDeliveryBoundary ? "pass" : "watch",
    },
    {
      id: "session-pack",
      label: "Session pack",
      detail: hasSessionPack
        ? "Er is een Codex-sessiepakket beschikbaar voor afgebakende uitvoering."
        : "Maak een sessiepakket voordat je een releasekritieke Codex-ronde uitvoert.",
      route: `/projects/${project.id}/session-packs`,
      status: hasSessionPack ? "pass" : hasDeliveryBoundary ? "block" : "watch",
    },
    {
      id: "feedback-closure",
      label: "Afsluiting van feedback",
      detail: hasAcceptedFeedback
        ? "Goedgekeurd uitvoeringsresultaat bestaat en kan de huidige toestand voeden."
        : hasOpenFeedback
          ? "Er is uitvoeringsresultaat, maar het moet nog beoordeeld worden."
          : "Er is nog geen goedgekeurd uitvoeringsresultaat voor de laatste leveringscyclus.",
      route: `/projects/${project.id}/execution-feedback`,
      status: hasAcceptedFeedback ? "pass" : hasOpenFeedback ? "block" : "watch",
    },
    {
      id: "risk-surface",
      label: "Risicovlak",
      detail: highRisks.length
        ? `${highRisks.length} signalen met hoog risico in de uitvoeringscyclus vragen aandacht.`
        : mediumRisks.length
          ? `${mediumRisks.length} signalen met gemiddeld risico in de uitvoeringscyclus moeten gecontroleerd worden.`
          : "Er zijn momenteel geen blokkerende risico's in de uitvoeringscyclus.",
      route: `/projects/${project.id}/build-loop`,
      status: highRisks.length ? "block" : mediumRisks.length ? "watch" : "pass",
    },
  ];

  const blockingGates = gates.filter((gate) => gate.status === "block");
  const watchGates = gates.filter((gate) => gate.status === "watch");
  const score = Math.round(gates.reduce((sum, gate) => sum + gateScore(gate.status), 0) / gates.length);
  const verdict = blockingGates.length ? "blocked" : watchGates.length ? "watch" : "release-track";

  return {
    score,
    verdict,
    verdictLabel:
      verdict === "release-track"
        ? "Release-track"
        : verdict === "watch"
          ? "Aandachtspunten"
          : "Blocked",
    gates,
    blockingGates,
    watchGates,
    validationCommands: releaseValidationCommands,
    towerCommands: towerReleaseCommands,
  };
};
