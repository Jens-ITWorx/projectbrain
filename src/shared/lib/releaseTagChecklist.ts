import type { RealReleaseEvidenceRecord } from "@/shared/api/realClient";
import type { Project } from "@/shared/lib/model";
import type { ReleaseRcGoNoGoSummary } from "@/shared/lib/releaseRcGoNoGo";
import { buildReleaseSignoff } from "@/shared/lib/releaseSignoff";

export type ReleaseTagChecklist = {
  filename: string;
  markdown: string;
  commands: string[];
  canTag: boolean;
};

const safeSlug = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "project";

export const buildReleaseTagChecklist = (
  project: Project,
  summary: ReleaseRcGoNoGoSummary,
  records: RealReleaseEvidenceRecord[],
): ReleaseTagChecklist => {
  const signoff = buildReleaseSignoff(records);
  const tagName = `rc-${new Date().toISOString().slice(0, 10)}-${safeSlug(project.id)}`;
  const commands = [
    "git status --short",
    `git tag -a ${tagName} -m "ProjectBrain RC candidate: ${project.name}"`,
    "git push gitea main --tags",
  ];
  const proofLines = signoff.items
    .filter((item) => item.required)
    .map((item) => `- [${item.status === "ready" ? "x" : " "}] ${item.label}: ${item.record?.title ?? item.detail}`);
  const blockerLines = summary.blockers.length ? summary.blockers.map((item) => `- ${item}`) : ["- None"];
  const warningLines = summary.warnings.length ? summary.warnings.map((item) => `- ${item}`) : ["- None"];

  const markdown = [
    `# ${project.name} RC Tag Checklist`,
    "",
    `Project: ${project.id}`,
    `Domain: ${project.domain}`,
    `Generated: ${new Date().toISOString()}`,
    `Verdict: ${summary.label}`,
    "",
    "## Decision",
    "",
    summary.summary,
    "",
    `Next action: ${summary.nextAction}`,
    "",
    "## Required Proof",
    "",
    ...proofLines,
    "",
    "## Review Coverage",
    "",
    `Accepted reviews: ${summary.acceptedReviews}/${summary.requiredProof}`,
    `Reviewed required proof: ${summary.reviewedRequiredProof}/${summary.requiredProof}`,
    "",
    "## Blockers",
    "",
    ...blockerLines,
    "",
    "## Warnings",
    "",
    ...warningLines,
    "",
    "## Operator Commands",
    "",
    "Run these manually only when the verdict is `Go for RC tag` and the working tree is clean:",
    "",
    "```bash",
    ...commands,
    "```",
    "",
    "## Operator Signoff",
    "",
    "- [ ] Current Tower commit matches the intended release commit.",
    "- [ ] Release evidence is reviewed and accepted.",
    "- [ ] Backup and restore dry-run proof are present.",
    "- [ ] Residual risks are recorded.",
  ].join("\n");

  return {
    filename: `${safeSlug(project.id)}-${tagName}-tag-checklist.md`,
    markdown,
    commands,
    canTag: summary.decision === "go",
  };
};
