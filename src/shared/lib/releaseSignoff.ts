import { isReleaseEvidenceSmokeRecord, type ReleaseEvidenceHygieneRecord } from "@/shared/lib/releaseEvidenceHygiene";
import type { ReleaseEvidenceCapturePayload } from "@/shared/lib/releaseEvidence";

export type ReleaseSignoffRecord = ReleaseEvidenceHygieneRecord & {
  kind: "validation" | "tower_smoke" | "browser_audit" | "backup" | "restore_dry_run" | "deployment" | "release_gate" | "operator_note";
  title: string;
  route?: string;
};

export type ReleaseSignoffRequirement = {
  id: string;
  label: string;
  detail: string;
  acceptedKinds: ReleaseSignoffRecord["kind"][];
  acceptedSources?: RegExp[];
  required: boolean;
};

export type ReleaseSignoffItem = ReleaseSignoffRequirement & {
  status: "ready" | "missing";
  record?: ReleaseSignoffRecord;
};

export type ReleaseSignoffCaptureDraft = {
  outputText?: string;
  operatorNote?: string;
  residualRisk?: string;
  verifiedBy?: string;
};

export const releaseSignoffRequirements: ReleaseSignoffRequirement[] = [
  {
    id: "validation",
    label: "Controle groen",
    detail: "Typecheck, lint, build, audit:all en backendcontrole hebben een vastgelegd record.",
    acceptedKinds: ["validation", "release_gate"],
    acceptedSources: [/validation/i, /audit/i],
    required: true,
  },
  {
    id: "tower-runtime",
    label: "Tower-runtime gezond",
    detail: "Bewijs van Tower-deploy, gezondheid/gereedheid of runtime-smoketest is vastgelegd.",
    acceptedKinds: ["tower_smoke", "deployment", "release_gate"],
    acceptedSources: [/tower/i, /runtime/i, /readiness/i],
    required: true,
  },
  {
    id: "browser-proof",
    label: "Browserbewijs",
    detail: "De browsersmoketest van de releaseoperator of een handmatige browseraudit is geslaagd op de gedeployde URL.",
    acceptedKinds: ["browser_audit"],
    acceptedSources: [/release-operator-smoke/i, /browser/i, /rc76/i],
    required: true,
  },
  {
    id: "backup",
    label: "Back-up vastgelegd",
    detail: "Er bestaat een back-uprecord voor de releasetoestand.",
    acceptedKinds: ["backup"],
    required: true,
  },
  {
    id: "restore-dry-run",
    label: "Testherstel",
    detail: "Er bestaat een record van een testherstel dat buiten de live gegevens is gecontroleerd.",
    acceptedKinds: ["restore_dry_run"],
    required: true,
  },
  {
    id: "operator-signoff",
    label: "Goedkeuring door operator",
    detail: "Een notitie van een menselijke operator of een releasepoortrecord bevestigt de RC-beslissing.",
    acceptedKinds: ["operator_note", "release_gate"],
    required: true,
  },
];

const isVerified = (record: ReleaseSignoffRecord) =>
  record.status === "verified" || record.verificationState === "verified";

const matchesRequirement = (record: ReleaseSignoffRecord, requirement: ReleaseSignoffRequirement) => {
  if (!isVerified(record)) return false;
  if (requirement.acceptedKinds.includes(record.kind)) return true;
  return requirement.acceptedSources?.some((pattern) =>
    pattern.test(record.source) ||
    pattern.test(record.createdBy) ||
    pattern.test(record.command ?? "") ||
    pattern.test(record.title),
  ) ?? false;
};

export const buildReleaseSignoff = <TRecord extends ReleaseSignoffRecord>(records: TRecord[]) => {
  const sorted = records
    .filter((record) => !record.source.startsWith("release-evidence-review-"))
    .sort((left, right) => new Date(right.capturedAt).getTime() - new Date(left.capturedAt).getTime());
  const items: ReleaseSignoffItem[] = releaseSignoffRequirements.map((requirement) => {
    const record = sorted.find((candidate) => matchesRequirement(candidate, requirement));
    return {
      ...requirement,
      status: record ? "ready" : "missing",
      ...(record ? { record } : {}),
    };
  });
  const requiredItems = items.filter((item) => item.required);
  const readyRequired = requiredItems.filter((item) => item.status === "ready").length;
  const missingRequired = requiredItems.filter((item) => item.status === "missing");
  const smokeProofCount = records.filter(isReleaseEvidenceSmokeRecord).length;
  const operatorProofCount = records.length - smokeProofCount;

  return {
    items,
    readyRequired,
    totalRequired: requiredItems.length,
    missingRequired,
    smokeProofCount,
    operatorProofCount,
    isReady: missingRequired.length === 0,
    verdict: missingRequired.length === 0 ? "Klaar voor RC-tagbeoordeling" : "RC-tag aanhouden",
    summary:
      missingRequired.length === 0
        ? "Alle vereiste releasebewijscategorieën worden vertegenwoordigd door gecontroleerde releasebewijsrecords."
        : `${missingRequired.length} required release proof categor${missingRequired.length === 1 ? "y is" : "ies are"} still missing.`,
  };
};

const releaseSignoffCaptureConfig: Record<string, Pick<ReleaseEvidenceCapturePayload, "kind" | "title" | "summary" | "command" | "outputText">> = {
  validation: {
    kind: "validation",
    title: "Controlebewijs voor de release vastgelegd",
    summary: "De operator heeft bevestigd dat de releasecontroleset is afgerond voor de huidige releasekandidaat.",
    command: "pnpm exec tsc --noEmit && pnpm run lint && pnpm run build && pnpm run audit:all && pnpm run validate:backend",
    outputText: "Plak of bewaar de controleuitvoer die bewijst dat de commandoset geslaagd is.",
  },
  "tower-runtime": {
    kind: "tower_smoke",
    title: "Tower-runtimebewijs vastgelegd",
    summary: "De operator heeft bevestigd dat Tower-deploy, gezondheids- en gereedheidscontroles zijn geslaagd voor de huidige releasekandidaat.",
    command: "curl -fsS http://[tower-host]:[external-port]/api/health && curl -fsS http://[tower-host]:[external-port]/api/system/readiness",
    outputText: "Plak of bewaar de gezondheids-/gereedheidsuitvoer van Tower.",
  },
  "browser-proof": {
    kind: "browser_audit",
    title: "Browserbewijs voor de release vastgelegd",
    summary: "De operator heeft bevestigd dat de gedeployde browserflow is gecontroleerd op releasegereedheid.",
    command: "PROJECTBRAIN_SMOKE_URL=http://[tower-host]:[external-port] pnpm run smoke:release-operator",
    outputText: "Plak of bewaar de PASS-uitvoer van de browsersmoketest.",
  },
  backup: {
    kind: "backup",
    title: "Back-upbewijs voor de release vastgelegd",
    summary: "De operator heeft bevestigd dat er een appdata-back-up met tijdstempel bestaat buiten het live applicatiegegevenspad.",
    command: "ls -lh /mnt/pool/appdata/projectbrain-backups | tail -5",
    outputText: "Plak of bewaar de lijst van het back-uparchief.",
  },
  "restore-dry-run": {
    kind: "restore_dry_run",
    title: "Testherstelbewijs vastgelegd",
    summary: "De operator heeft bevestigd dat een back-uparchief is uitgepakt en weg van live gegevens is gecontroleerd.",
    command: "find /mnt/pool/appdata/projectbrain-restore-dry-run -maxdepth 2 -type d | sort | head -20",
    outputText: "Plak of bewaar de uitvoer van de inspectie van het testherstel.",
  },
  "operator-signoff": {
    kind: "operator_note",
    title: "RC-goedkeuring door operator vastgelegd",
    summary: "De operator heeft bevestigd dat het vereiste releasebewijs is beoordeeld voor het taggen van de RC.",
    outputText: "Leg de menselijke goedkeuringsnotitie, de tagkandidaat en de resterende risico's vast.",
  },
};

export const buildReleaseSignoffCapturePayload = (
  projectId: string,
  requirementId: string,
  publicBaseUrl: string,
  draft: ReleaseSignoffCaptureDraft = {},
): ReleaseEvidenceCapturePayload | undefined => {
  const config = releaseSignoffCaptureConfig[requirementId];
  if (!config) return undefined;

  const outputText = draft.outputText?.trim() || config.outputText;
  const operatorNote = draft.operatorNote?.trim();
  const residualRisk = draft.residualRisk?.trim();
  const verifiedBy = draft.verifiedBy?.trim() || "operator";
  const summaryAdditions = [
    operatorNote ? `Notitie van operator: ${operatorNote}` : undefined,
    residualRisk ? `Resterend risico: ${residualRisk}` : undefined,
  ].filter(Boolean);

  return {
    ...config,
    summary: summaryAdditions.length ? `${config.summary} ${summaryAdditions.join(" ")}` : config.summary,
    outputText,
    status: "verified",
    route: `${publicBaseUrl}/projects/${projectId}/runtime#release-evidence`,
    source: `release-signoff-${requirementId}`,
    confidence: 100,
    evidenceStrength: "verified",
    verificationState: "verified",
    createdBy: "operator",
    verifiedBy,
    metadata: {
      projectId,
      signoffRequirementId: requirementId,
      captureSource: "rc79-release-signoff-shortcut",
      composerSource: "rc80-release-evidence-composer",
      operatorNote: operatorNote ?? "",
      residualRisk: residualRisk ?? "",
    },
  };
};
