import { releaseOperatorSmokeCommand } from "@/shared/lib/releaseReadiness";

export type ReleaseEvidenceCapturePayload = {
  kind: "validation" | "tower_smoke" | "browser_audit" | "backup" | "restore_dry_run" | "deployment" | "release_gate" | "operator_note";
  title: string;
  summary: string;
  status: "captured" | "verified" | "rejected" | "superseded";
  command?: string;
  outputText?: string;
  route?: string;
  source: string;
  confidence: number;
  evidenceStrength: "weak" | "medium" | "strong" | "verified";
  verificationState: "unverified" | "needs evidence" | "verified" | "blocked";
  createdBy: string;
  verifiedBy?: string;
  metadata?: Record<string, unknown>;
};

export type ReleaseEvidenceStep = {
  id: string;
  title: string;
  description: string;
  command: string;
  expectedEvidence: string;
};

export type ReleaseEvidenceChecklistItem = {
  id: string;
  label: string;
  detail: string;
};

export const releaseEvidenceValidationCommands = [
  "pnpm exec tsc --noEmit",
  "pnpm run lint",
  "pnpm run build",
  "pnpm run audit:all",
  releaseOperatorSmokeCommand,
  "pnpm run validate:backend",
];

export const buildReleaseOperatorSmokeCommand = (publicBaseUrl: string) =>
  releaseOperatorSmokeCommand.replace("http://[tower-ip]:1209", publicBaseUrl);

export const buildReleaseOperatorSmokeEvidencePayload = (
  projectId: string,
  publicBaseUrl: string,
): ReleaseEvidenceCapturePayload => {
  const command = buildReleaseOperatorSmokeCommand(publicBaseUrl);

  return {
    kind: "browser_audit",
    title: "Smoketest van de releaseoperator geslaagd",
    summary: "De click-through van de releasebewijsstrook en het herstel van het beslissingsbewijs zijn beide geslaagd op de gedeployde ProjectBrain-URL.",
    status: "verified",
    command,
    outputText: "Plak hier de PASS-uitvoer van pnpm run smoke:release-operator voordat je het releasebewijs opslaat.",
    route: `${publicBaseUrl}/projects/${projectId}/runtime#release-evidence`,
    source: "release-operator-smoke",
    confidence: 100,
    evidenceStrength: "verified",
    verificationState: "verified",
    createdBy: "operator",
    verifiedBy: "operator",
    metadata: {
      projectId,
      proofSignals: ["click-through van de releasebewijsstrook", "herstel van het beslissingsbewijs"],
      commandSource: "releaseOperatorSmokeCommand",
    },
  };
};

export const formatReleaseEvidenceCurl = (
  projectId: string,
  payload: ReleaseEvidenceCapturePayload,
  apiBaseUrl = "",
) => {
  const base = apiBaseUrl.replace(/\/$/, "");
  const endpoint = `${base}/api/projects/${projectId}/release-evidence`;

  return [
    `curl -fsS -X POST "${endpoint}" \\`,
    '  -H "Content-Type: application/json" \\',
    `  -H "Idempotency-Key: release-operator-smoke-${projectId}-$(date +%Y%m%d%H%M%S)" \\`,
    `  --data '${JSON.stringify(payload, null, 2).replace(/'/g, "'\\''")}'`,
  ].join("\n");
};

export const towerBackupSteps: ReleaseEvidenceStep[] = [
  {
    id: "stop-container",
    title: "ProjectBrain pauzeren",
    description: "Stop de enige ProjectBrain-container voordat je de ingebedde databasebestanden kopieert.",
    command: "docker stop projectbrain",
    expectedEvidence: "Docker meldt dat de projectbrain-container netjes is gestopt.",
  },
  {
    id: "create-backup",
    title: "Appdata-back-up maken",
    description: "Archiveer de blijvende ProjectBrain-appdata, inclusief de ingebedde Postgres-gegevensmap.",
    command: "mkdir -p /mnt/pool/appdata/projectbrain-backups && tar -C /mnt/pool/appdata -czf /mnt/pool/appdata/projectbrain-backups/projectbrain-appdata-$(date +%Y%m%d-%H%M%S).tgz projectbrain",
    expectedEvidence: "Er bestaat een archief met tijdstempel in /mnt/pool/appdata/projectbrain-backups.",
  },
  {
    id: "restart-container",
    title: "ProjectBrain herstarten",
    description: "Zet de app terug nadat het back-uparchief is geschreven.",
    command: "docker start projectbrain && docker ps --filter name=projectbrain",
    expectedEvidence: "De projectbrain-container keert terug naar de status gezond/actief.",
  },
];

export const towerRestoreDryRunSteps: ReleaseEvidenceStep[] = [
  {
    id: "inspect-archive",
    title: "Laatste back-up inspecteren",
    description: "Toon de inhoud van het archief voordat je iets uitpakt.",
    command: "tar -tzf /mnt/pool/appdata/projectbrain-backups/<backup-file>.tgz | head",
    expectedEvidence: "Het archief bevat de verwachte projectbrain-appdatapaden.",
  },
  {
    id: "extract-dry-run",
    title: "Uitpakken naar een testmap",
    description: "Herstel naar een aparte map, nooit over het live appdata-pad.",
    command: "rm -rf /mnt/pool/appdata/projectbrain-restore-dry-run && mkdir -p /mnt/pool/appdata/projectbrain-restore-dry-run && tar -xzf /mnt/pool/appdata/projectbrain-backups/<backup-file>.tgz -C /mnt/pool/appdata/projectbrain-restore-dry-run --strip-components=1",
    expectedEvidence: "De testmap bevat het herstelde appdata zonder de live projectbrain-map aan te raken.",
  },
  {
    id: "verify-dry-run",
    title: "Herstelde structuur controleren",
    description: "Controleer in de herstelde kopie op de blijvende database- en runtimemappen.",
    command: "find /mnt/pool/appdata/projectbrain-restore-dry-run -maxdepth 2 -type d | sort | head -20",
    expectedEvidence: "De herstelde structuur bevat de verwachte runtime- en databasemappen.",
  },
];

export const releaseEvidenceChecklist: ReleaseEvidenceChecklistItem[] = [
  {
    id: "local-validation",
    label: "Lokale controle groen",
    detail: "Typecheck, lint, build, audit:all en backendcontrole zijn voltooid na de laatste codewijziging.",
  },
  {
    id: "tower-rebuild",
    label: "Tower-rebuild voltooid",
    detail: "Unraid heeft de beoogde commit opgehaald, ProjectBrain opnieuw gebouwd en de enige container herstart.",
  },
  {
    id: "health-smoke",
    label: "Gezondheids- en gereedheidssmoketest vastgelegd",
    detail: "De frontendroute, /api/health en /api/system/readiness gaven de verwachte releasesignalen.",
  },
  {
    id: "release-operator-smoke",
    label: "Smoketest van de releaseoperator vastgelegd",
    detail: "De browserbewijzen voor de click-through van de releasebewijsstrook en het herstel van het beslissingsbewijs zijn beide geslaagd op de gedeployde URL.",
  },
  {
    id: "backup-created",
    label: "Back-uparchief gemaakt",
    detail: "Er bestaat een appdata-back-up met tijdstempel buiten de live appdata-map.",
  },
  {
    id: "restore-dry-run",
    label: "Testherstel geïnspecteerd",
    detail: "Het back-uparchief is uitgepakt in een aparte testmap en geïnspecteerd zonder live gegevens aan te raken.",
  },
  {
    id: "browser-flow",
    label: "Browserflow gecontroleerd",
    detail: "Projecten, Werkruimte, Uitvoeringscyclus, Repositorybouwer, sessiepakketten, overdrachten en feedback zijn na de rebuild geopend.",
  },
];
