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
    label: "Validation green",
    detail: "Typecheck, lint, build, audit:all and backend validation have a captured record.",
    acceptedKinds: ["validation", "release_gate"],
    acceptedSources: [/validation/i, /audit/i],
    required: true,
  },
  {
    id: "tower-runtime",
    label: "Tower runtime healthy",
    detail: "Tower deploy, health/readiness or runtime smoke proof is captured.",
    acceptedKinds: ["tower_smoke", "deployment", "release_gate"],
    acceptedSources: [/tower/i, /runtime/i, /readiness/i],
    required: true,
  },
  {
    id: "browser-proof",
    label: "Browser proof",
    detail: "Release operator browser smoke or manual browser audit passed against the deployed URL.",
    acceptedKinds: ["browser_audit"],
    acceptedSources: [/release-operator-smoke/i, /browser/i, /rc76/i],
    required: true,
  },
  {
    id: "backup",
    label: "Backup captured",
    detail: "A backup record exists for the release state.",
    acceptedKinds: ["backup"],
    required: true,
  },
  {
    id: "restore-dry-run",
    label: "Restore dry-run",
    detail: "A restore dry-run record exists and was verified outside live data.",
    acceptedKinds: ["restore_dry_run"],
    required: true,
  },
  {
    id: "operator-signoff",
    label: "Operator signoff",
    detail: "A human operator note or release gate record confirms the RC decision.",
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
    verdict: missingRequired.length === 0 ? "Ready for RC tag review" : "Hold RC tag",
    summary:
      missingRequired.length === 0
        ? "All required release proof categories are represented by verified release evidence records."
        : `${missingRequired.length} required release proof categor${missingRequired.length === 1 ? "y is" : "ies are"} still missing.`,
  };
};

const releaseSignoffCaptureConfig: Record<string, Pick<ReleaseEvidenceCapturePayload, "kind" | "title" | "summary" | "command" | "outputText">> = {
  validation: {
    kind: "validation",
    title: "Release validation proof captured",
    summary: "Operator confirmed the release validation set completed for the current release candidate.",
    command: "pnpm exec tsc --noEmit && pnpm run lint && pnpm run build && pnpm run audit:all && pnpm run validate:backend",
    outputText: "Paste or retain the validation output that proves the command set passed.",
  },
  "tower-runtime": {
    kind: "tower_smoke",
    title: "Tower runtime proof captured",
    summary: "Operator confirmed Tower deploy, health and readiness checks passed for the current release candidate.",
    command: "curl -fsS http://[tower-host]:[external-port]/api/health && curl -fsS http://[tower-host]:[external-port]/api/system/readiness",
    outputText: "Paste or retain the Tower health/readiness output.",
  },
  "browser-proof": {
    kind: "browser_audit",
    title: "Browser release proof captured",
    summary: "Operator confirmed the deployed browser flow was checked for release readiness.",
    command: "PROJECTBRAIN_SMOKE_URL=http://[tower-host]:[external-port] pnpm run smoke:release-operator",
    outputText: "Paste or retain the browser smoke PASS output.",
  },
  backup: {
    kind: "backup",
    title: "Release backup proof captured",
    summary: "Operator confirmed a timestamped appdata backup exists outside the live application data path.",
    command: "ls -lh /mnt/pool/appdata/projectbrain-backups | tail -5",
    outputText: "Paste or retain the backup archive listing.",
  },
  "restore-dry-run": {
    kind: "restore_dry_run",
    title: "Restore dry-run proof captured",
    summary: "Operator confirmed a backup archive was extracted and inspected away from live data.",
    command: "find /mnt/pool/appdata/projectbrain-restore-dry-run -maxdepth 2 -type d | sort | head -20",
    outputText: "Paste or retain the restore dry-run inspection output.",
  },
  "operator-signoff": {
    kind: "operator_note",
    title: "Operator RC signoff captured",
    summary: "Operator confirmed the required release proof was reviewed before RC tagging.",
    outputText: "Record the human signoff note, tag candidate and residual risks.",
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
    operatorNote ? `Operator note: ${operatorNote}` : undefined,
    residualRisk ? `Residual risk: ${residualRisk}` : undefined,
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
