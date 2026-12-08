export type FinalReleaseEvidenceItem = {
  id: string;
  label: string;
  owner: "local" | "tower" | "browser" | "release";
  evidence: string;
  command?: string;
};

export type FinalReleaseDecision = {
  id: string;
  label: string;
  goSignal: string;
  holdSignal: string;
};

export const finalReleaseEvidenceItems: FinalReleaseEvidenceItem[] = [
  {
    id: "source-clean",
    label: "Source state is clean",
    owner: "local",
    evidence: "git status --short returns no uncommitted release files after the final commit.",
    command: "git status --short && git log --oneline -1",
  },
  {
    id: "validation-green",
    label: "Validation is green",
    owner: "local",
    evidence: "Typecheck, lint, production build, audit:all and backend validation pass from the release commit.",
    command: "pnpm exec tsc --noEmit && pnpm run lint && pnpm run build && pnpm run audit:all && pnpm run validate:backend",
  },
  {
    id: "tower-single-container",
    label: "Tower runs one healthy container",
    owner: "tower",
    evidence: "docker ps shows one projectbrain container on the configured external port with healthy status.",
    command: "docker ps --format 'table {{.Names}}\\t{{.Image}}\\t{{.Status}}\\t{{.Ports}}' | grep -E 'projectbrain|NAMES'",
  },
  {
    id: "readiness-database",
    label: "Readiness proves database mode",
    owner: "tower",
    evidence: "/api/system/readiness returns status ready, dataSource database, reachable Postgres and applied migrations.",
    command: "curl -fsS http://[tower-host]:[external-port]/api/system/readiness",
  },
  {
    id: "backup-restore",
    label: "Backup and restore dry-run captured",
    owner: "tower",
    evidence: "A timestamped appdata archive exists and extracts into projectbrain-restore-dry-run without touching live data.",
    command: "ls -lh /mnt/pool/appdata/projectbrain-backups && find /mnt/pool/appdata/projectbrain-restore-dry-run -maxdepth 2 -type d | sort | head -20",
  },
  {
    id: "browser-flow",
    label: "Browser flow verified",
    owner: "browser",
    evidence: "Projects, Runtime Readiness, Build Loop, Repo Builder, Handoffs and Session Packs open without console errors.",
  },
  {
    id: "release-note",
    label: "Release note is written",
    owner: "release",
    evidence: "Update Manifest and stabilization docs describe the release state, known limits and next RC action.",
  },
];

export const finalReleaseDecisions: FinalReleaseDecision[] = [
  {
    id: "rc-tag",
    label: "Create RC tag",
    goSignal: "All evidence items are captured and Tower stays healthy after rebuild.",
    holdSignal: "Any validation, readiness, backup, restore dry-run or browser smoke item is missing.",
  },
  {
    id: "persistence-next",
    label: "Resume database parity",
    goSignal: "P2 database runtime remains green and the current UI flow is stable enough to support deeper backend replacement.",
    holdSignal: "Frontend still depends on unverified local-only behavior for the release-critical path.",
  },
  {
    id: "user-docs",
    label: "Prepare operator guide",
    goSignal: "The app can explain startup, project continuation, build-loop execution and restore evidence in product language.",
    holdSignal: "The operator still needs chat history to understand deploy, backup or recovery.",
  },
];

export const finalReleaseTowerCommands = [
  "cd /mnt/pool/appdata/brain",
  "git pull --ff-only gitea main",
  "sh scripts/deploy-unraid-single.sh",
  "curl -fsS http://[tower-host]:[external-port]/api/health",
  "curl -fsS http://[tower-host]:[external-port]/api/system/readiness",
];
