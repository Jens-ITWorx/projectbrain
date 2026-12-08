import type { CodexSessionPack } from "@/shared/lib/model";
import { formatCodexSessionPackJson, formatCodexSessionPackMarkdown } from "@/shared/lib/codexSessionPack";
import { downloadBlobFile, downloadTextFile } from "@/shared/lib/downloads";
import { strToU8, zipSync } from "fflate";

export type CodexSessionPackBundleFile = {
  filename: string;
  content: string;
  mimeType: string;
  description: string;
};

export const formatAllowedFilesManifest = (pack: CodexSessionPack) => [
  `# Allowed files for ${pack.title}`,
  "",
  "Only these files are inside the normal edit scope for this Codex session.",
  "",
  ...(pack.allowedFiles.length ? pack.allowedFiles.map((file) => `- ${file}`) : ["- none"]),
  "",
  "Expected file impacts:",
  ...(pack.expectedFileImpacts.length
    ? pack.expectedFileImpacts.map((impact) => `- ${impact.riskLevel.toUpperCase()} ${impact.action.toUpperCase()} ${impact.path}: ${impact.expectedChangeSummary}`)
    : ["- none"]),
].join("\n");

export const formatForbiddenChangesManifest = (pack: CodexSessionPack) => [
  `# Forbidden changes for ${pack.title}`,
  "",
  "Do not perform these changes in this session unless a human explicitly updates the pack or creates a new handoff.",
  "",
  ...(pack.forbiddenChanges.length ? pack.forbiddenChanges.map((item) => `- ${item}`) : ["- none"]),
  "",
  "Blocking rules:",
  ...pack.validationPlan.blockingFailureRules.map((rule) => `- ${rule}`),
].join("\n");

export const formatValidationPlanMarkdown = (pack: CodexSessionPack) => [
  `# Validation plan for ${pack.title}`,
  "",
  "## Required commands",
  ...(pack.validationPlan.requiredCommands.length ? pack.validationPlan.requiredCommands.map((command) => `- ${command}`) : ["- none"]),
  "",
  "## Optional commands",
  ...(pack.validationPlan.optionalCommands.length ? pack.validationPlan.optionalCommands.map((command) => `- ${command}`) : ["- none"]),
  "",
  "## Manual checks",
  ...pack.validationPlan.manualChecks.map((check) => `- [ ] ${check}`),
  "",
  "## Blocking failure rules",
  ...pack.validationPlan.blockingFailureRules.map((rule) => `- ${rule}`),
  "",
  "## Expected evidence",
  ...pack.validationPlan.expectedEvidence.map((item) => `- ${item}`),
].join("\n");

export const formatRollbackPlanMarkdown = (pack: CodexSessionPack) => [
  `# Rollback plan for ${pack.title}`,
  "",
  ...(pack.rollbackPlan.length ? pack.rollbackPlan.map((step) => `- ${step}`) : ["- none"]),
  "",
  "If rollback needs a broader change than this list allows, stop and create a new scoped handoff.",
].join("\n");

export const formatFeedbackTemplateMarkdown = (pack: CodexSessionPack) => [
  `# Feedback template for ${pack.title}`,
  "",
  "Paste the final Codex report using these headings so ProjectBrain can parse the execution evidence.",
  "",
  "## Changed files",
  pack.feedbackTemplate.changedFilesTemplate,
  "",
  "## Validation output",
  pack.feedbackTemplate.validationOutputTemplate,
  "",
  "## Warnings",
  pack.feedbackTemplate.warningsTemplate,
  "",
  "## Unresolved issues",
  pack.feedbackTemplate.unresolvedIssuesTemplate,
  "",
  "## What was not changed",
  "- <explicit non-changes>",
  "",
  "## Final status",
  "- success|partial|failed|unknown",
  "",
  "## Final report",
  pack.feedbackTemplate.finalReportTemplate,
].join("\n");

export const formatImportableFeedbackTemplate = (pack: CodexSessionPack) => [
  "Summary:",
  "<one paragraph>",
  "",
  "Changed files:",
  ...(pack.allowedFiles.length ? pack.allowedFiles.slice(0, 20).map((file) => `- modified ${file} - <what changed and why>`) : ["- <path> - <what changed and why>"]),
  "",
  "Validation output:",
  ...(pack.validationPlan.requiredCommands.length ? pack.validationPlan.requiredCommands.map((command) => `- ${command} - passed|failed|not-run - <short output or reason>`) : ["- <command> - passed|failed|not-run - <short output or reason>"]),
  "",
  "Warnings:",
  "- none",
  "",
  "Unresolved issues:",
  "- none",
  "",
  "What was not changed:",
  "- <explicit non-changes>",
  "",
  "Final status:",
  "- success|partial|failed|unknown",
].join("\n");

export const formatSessionPackReadme = (pack: CodexSessionPack) => [
  `# Run this Codex session: ${pack.title}`,
  "",
  "## Production operator preflight",
  "- Confirm this ZIP came from the selected ProjectBrain session pack.",
  "- Confirm the task, allowed files, forbidden changes, validation plan and rollback plan are understandable before starting Codex.",
  "- Keep `feedback-template.md` open while Codex runs so the final report comes back in a parseable format.",
  "- Stop and return to ProjectBrain if the work requires source files or runtime changes outside this pack.",
  "",
  "## Quick start",
  "1. Read `codex-session-pack.md` first.",
  "2. Treat `allowed-files.txt` as the normal edit scope.",
  "3. Check `forbidden-changes.md` before touching adjacent files.",
  "4. Run or explicitly mark every required command in `validation-plan.md`.",
  "5. Return the final report using `feedback-template.md`.",
  "",
  "## Objective",
  pack.objective,
  "",
  "## Bundle contents",
  "- codex-session-pack.md",
  "- codex-session-pack.json",
  "- allowed-files.txt",
  "- forbidden-changes.md",
  "- validation-plan.md",
  "- rollback-plan.md",
  "- feedback-template.md",
  "- README_RUN_THIS_CODEX_SESSION.md",
  "- RUN_VALIDATION.ps1",
  "- run-validation.sh",
  "- importable-feedback-template.txt",
  "- bundle-manifest.json",
  "",
  "This ZIP intentionally contains instructions, validation scripts, templates and metadata only. It does not contain repository source code, build output, backups, secrets or project data dumps.",
  "",
  "## Readiness",
  `- Quality: ${pack.qualityScore.score}% (${pack.qualityScore.grade})`,
  `- Feedback template complete: ${pack.feedbackTemplate.finalReportTemplate.trim() ? "yes" : "no"}`,
  `- Validation plan complete: ${pack.validationPlan.requiredCommands.length ? "yes" : "no"}`,
  `- Allowed files present: ${pack.allowedFiles.length ? "yes" : "no"}`,
  `- Rollback plan present: ${pack.rollbackPlan.length ? "yes" : "no"}`,
  "",
  "## Warnings",
  ...(pack.warnings.length ? pack.warnings.map((warning) => `- ${warning}`) : ["- none"]),
].join("\n");

const quotePowerShell = (value: string) => value.replace(/'/g, "''");
const quoteShell = (value: string) => value.replace(/'/g, "'\"'\"'");

export const formatPowerShellValidationScript = (pack: CodexSessionPack) => [
  "# ProjectBrain Codex session validation helper",
  "# This script prints the required validation commands for this session pack.",
  "# Review each command before running it in the target repository.",
  "",
  `$PackId = '${quotePowerShell(pack.id)}'`,
  "Write-Host \"ProjectBrain session pack: $PackId\"",
  "Write-Host \"Required validation commands:\"",
  ...(pack.validationPlan.requiredCommands.length
    ? pack.validationPlan.requiredCommands.map((command, index) => `Write-Host '${index + 1}. ${quotePowerShell(command)}'`)
    : ["Write-Host 'No required validation commands were provided.'"]),
  "",
  "Write-Host \"Manual checks are listed in validation-plan.md.\"",
  "Write-Host \"Paste command results into feedback-template.md after the Codex run.\"",
].join("\n");

export const formatShellValidationScript = (pack: CodexSessionPack) => [
  "#!/usr/bin/env bash",
  "set -euo pipefail",
  "",
  "# ProjectBrain Codex session validation helper.",
  "# This script prints the required validation commands for this session pack.",
  "# Review each command before running it in the target repository.",
  "",
  `PACK_ID='${quoteShell(pack.id)}'`,
  "printf 'ProjectBrain session pack: %s\\n' \"$PACK_ID\"",
  "printf 'Required validation commands:\\n'",
  ...(pack.validationPlan.requiredCommands.length
    ? pack.validationPlan.requiredCommands.map((command, index) => `printf '${index + 1}. ${quoteShell(command)}\\n'`)
    : ["printf 'No required validation commands were provided.\\n'"]),
  "",
  "printf 'Manual checks are listed in validation-plan.md.\\n'",
  "printf 'Paste command results into feedback-template.md after the Codex run.\\n'",
].join("\n");

export const buildCodexSessionPackFiles = (pack: CodexSessionPack): CodexSessionPackBundleFile[] => {
  const manifest = {
    packId: pack.id,
    title: pack.title,
    generatedAt: new Date().toISOString(),
    zipExport: true,
    instructionsAndScriptsOnly: true,
    excludedContent: ["repository source code", "build output", "repository backups", "secrets", "project data dumps"],
    files: [
      "codex-session-pack.md",
      "codex-session-pack.json",
      "allowed-files.txt",
      "forbidden-changes.md",
      "validation-plan.md",
      "rollback-plan.md",
      "feedback-template.md",
      "README_RUN_THIS_CODEX_SESSION.md",
      "RUN_VALIDATION.ps1",
      "run-validation.sh",
      "importable-feedback-template.txt",
    ],
  };

  return [
    {
      filename: "codex-session-pack.md",
      content: formatCodexSessionPackMarkdown(pack),
      mimeType: "text/markdown;charset=utf-8",
      description: "Human-readable Codex handoff bundle.",
    },
    {
      filename: "codex-session-pack.json",
      content: formatCodexSessionPackJson(pack),
      mimeType: "application/json;charset=utf-8",
      description: "Machine-readable session pack.",
    },
    {
      filename: "allowed-files.txt",
      content: formatAllowedFilesManifest(pack),
      mimeType: "text/plain;charset=utf-8",
      description: "Allowed file manifest.",
    },
    {
      filename: "forbidden-changes.md",
      content: formatForbiddenChangesManifest(pack),
      mimeType: "text/markdown;charset=utf-8",
      description: "Forbidden changes and blocking rules.",
    },
    {
      filename: "validation-plan.md",
      content: formatValidationPlanMarkdown(pack),
      mimeType: "text/markdown;charset=utf-8",
      description: "Required commands, optional commands, manual checks and expected evidence.",
    },
    {
      filename: "rollback-plan.md",
      content: formatRollbackPlanMarkdown(pack),
      mimeType: "text/markdown;charset=utf-8",
      description: "Rollback notes for this session.",
    },
    {
      filename: "feedback-template.md",
      content: formatFeedbackTemplateMarkdown(pack),
      mimeType: "text/markdown;charset=utf-8",
      description: "Codex final report template.",
    },
    {
      filename: "README_RUN_THIS_CODEX_SESSION.md",
      content: formatSessionPackReadme(pack),
      mimeType: "text/markdown;charset=utf-8",
      description: "Quick-start guide for the Codex session.",
    },
    {
      filename: "RUN_VALIDATION.ps1",
      content: formatPowerShellValidationScript(pack),
      mimeType: "text/plain;charset=utf-8",
      description: "PowerShell helper that prints required validation commands.",
    },
    {
      filename: "run-validation.sh",
      content: formatShellValidationScript(pack),
      mimeType: "text/x-shellscript;charset=utf-8",
      description: "Shell helper that prints required validation commands.",
    },
    {
      filename: "importable-feedback-template.txt",
      content: formatImportableFeedbackTemplate(pack),
      mimeType: "text/plain;charset=utf-8",
      description: "Plain text template optimized for pasting back into Execution Feedback.",
    },
    {
      filename: "bundle-manifest.json",
      content: JSON.stringify(manifest, null, 2),
      mimeType: "application/json;charset=utf-8",
      description: "Bundle file inventory and ZIP export note.",
    },
  ];
};

export const downloadCodexSessionPackBundle = (pack: CodexSessionPack) => {
  const folderSafePrefix = `${pack.projectId}-${pack.id}`.replace(/[^a-z0-9_.-]+/gi, "-").toLowerCase();
  buildCodexSessionPackFiles(pack).forEach((file, index) => {
    window.setTimeout(() => {
      downloadTextFile(`${folderSafePrefix}-${file.filename}`, file.content, file.mimeType);
    }, index * 120);
  });
};

export const buildZipEntriesFromSessionPack = (pack: CodexSessionPack): Record<string, Uint8Array> =>
  Object.fromEntries(buildCodexSessionPackFiles(pack).map((file) => [file.filename, strToU8(file.content)]));

export const getCodexSessionPackZipFilename = (pack: CodexSessionPack) =>
  `${pack.projectId}-${pack.id}-codex-session-pack.zip`.replace(/[^a-z0-9_.-]+/gi, "-").toLowerCase();

export const buildCodexSessionPackZipBlob = (pack: CodexSessionPack) =>
  new Blob([zipSync(buildZipEntriesFromSessionPack(pack))], { type: "application/zip" });

export const downloadCodexSessionPackZip = (pack: CodexSessionPack) => {
  downloadBlobFile(getCodexSessionPackZipFilename(pack), buildCodexSessionPackZipBlob(pack));
};
