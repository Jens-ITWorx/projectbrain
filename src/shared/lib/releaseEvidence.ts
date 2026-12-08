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
    title: "Release operator smoke passed",
    summary: "Release evidence lane click-through and review decision receipt recovery both passed against the deployed ProjectBrain URL.",
    status: "verified",
    command,
    outputText: "Paste the PASS output from pnpm run smoke:release-operator here before saving the release evidence record.",
    route: `${publicBaseUrl}/projects/${projectId}/runtime#release-evidence`,
    source: "release-operator-smoke",
    confidence: 100,
    evidenceStrength: "verified",
    verificationState: "verified",
    createdBy: "operator",
    verifiedBy: "operator",
    metadata: {
      projectId,
      proofSignals: ["release evidence lane click-through", "review decision receipt recovery"],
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
    title: "Pause ProjectBrain",
    description: "Stop the single ProjectBrain container before copying embedded database files.",
    command: "docker stop projectbrain",
    expectedEvidence: "Docker reports the projectbrain container stopped cleanly.",
  },
  {
    id: "create-backup",
    title: "Create appdata backup",
    description: "Archive persistent ProjectBrain appdata, including the embedded Postgres data directory.",
    command: "mkdir -p /mnt/pool/appdata/projectbrain-backups && tar -C /mnt/pool/appdata -czf /mnt/pool/appdata/projectbrain-backups/projectbrain-appdata-$(date +%Y%m%d-%H%M%S).tgz projectbrain",
    expectedEvidence: "A timestamped archive exists in /mnt/pool/appdata/projectbrain-backups.",
  },
  {
    id: "restart-container",
    title: "Restart ProjectBrain",
    description: "Bring the app back after the backup archive is written.",
    command: "docker start projectbrain && docker ps --filter name=projectbrain",
    expectedEvidence: "The projectbrain container returns to healthy/running state.",
  },
];

export const towerRestoreDryRunSteps: ReleaseEvidenceStep[] = [
  {
    id: "inspect-archive",
    title: "Inspect latest backup",
    description: "List archive contents before extracting anything.",
    command: "tar -tzf /mnt/pool/appdata/projectbrain-backups/<backup-file>.tgz | head",
    expectedEvidence: "Archive contains the expected projectbrain appdata paths.",
  },
  {
    id: "extract-dry-run",
    title: "Extract to dry-run folder",
    description: "Restore into a separate folder, never over the live appdata path.",
    command: "rm -rf /mnt/pool/appdata/projectbrain-restore-dry-run && mkdir -p /mnt/pool/appdata/projectbrain-restore-dry-run && tar -xzf /mnt/pool/appdata/projectbrain-backups/<backup-file>.tgz -C /mnt/pool/appdata/projectbrain-restore-dry-run --strip-components=1",
    expectedEvidence: "Dry-run folder contains restored appdata without touching the live projectbrain folder.",
  },
  {
    id: "verify-dry-run",
    title: "Verify restored structure",
    description: "Check for the persistent database and runtime folders in the restored copy.",
    command: "find /mnt/pool/appdata/projectbrain-restore-dry-run -maxdepth 2 -type d | sort | head -20",
    expectedEvidence: "The restored structure includes the expected runtime and database directories.",
  },
];

export const releaseEvidenceChecklist: ReleaseEvidenceChecklistItem[] = [
  {
    id: "local-validation",
    label: "Local validation green",
    detail: "Typecheck, lint, build, audit:all and backend validation completed after the last code change.",
  },
  {
    id: "tower-rebuild",
    label: "Tower rebuild completed",
    detail: "Unraid pulled the intended commit, rebuilt ProjectBrain and restarted the single container.",
  },
  {
    id: "health-smoke",
    label: "Health and readiness smoke captured",
    detail: "Frontend route, /api/health and /api/system/readiness returned expected release signals.",
  },
  {
    id: "release-operator-smoke",
    label: "Release operator smoke captured",
    detail: "The release evidence lane click-through and review decision receipt recovery browser proofs both passed against the deployed URL.",
  },
  {
    id: "backup-created",
    label: "Backup archive created",
    detail: "A timestamped appdata backup exists outside the live appdata directory.",
  },
  {
    id: "restore-dry-run",
    label: "Restore dry-run inspected",
    detail: "Backup archive was extracted to a separate dry-run folder and inspected without touching live data.",
  },
  {
    id: "browser-flow",
    label: "Browser flow checked",
    detail: "Projects, Workspace, Build Loop, Repo Builder, Session Packs, Handoffs and Feedback were opened after rebuild.",
  },
];
