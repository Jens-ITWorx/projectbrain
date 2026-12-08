import type { RealReleaseEvidenceRecord } from "@/shared/api/realClient";
import type { Project } from "@/shared/lib/model";
import type { BuildMetadataValue } from "@/shared/lib/buildMetadata";
import type { ReleaseRcGoNoGoSummary } from "@/shared/lib/releaseRcGoNoGo";
import type { ReleaseTagChecklist } from "@/shared/lib/releaseTagChecklist";

export type ReleaseNoteArchive = {
  filename: string;
  markdown: string;
};

const safeSlug = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "project";

export const buildReleaseNoteArchive = (
  project: Project,
  summary: ReleaseRcGoNoGoSummary,
  tagChecklist: ReleaseTagChecklist,
  records: RealReleaseEvidenceRecord[],
  buildMetadata: BuildMetadataValue[],
): ReleaseNoteArchive => {
  const generatedAt = new Date().toISOString();
  const releaseTag = buildMetadata.find((item) => item.label === "Release tag")?.value ?? "not provided";
  const commit = buildMetadata.find((item) => item.label === "Commit")?.value ?? "not provided";
  const assetSource = buildMetadata.find((item) => item.label === "Source")?.value ?? "not provided";
  const evidenceLines = records.slice(0, 12).map((record) =>
    `- ${record.title} (${record.kind}, ${record.status}, ${record.verificationState})`,
  );
  const metadataLines = buildMetadata.map((item) =>
    `- ${item.label}: ${item.value} (${item.provided ? item.envVar : "not provided"})`,
  );

  const markdown = [
    `# ${project.name} Release Note Archive`,
    "",
    `Project: ${project.id}`,
    `Generated: ${generatedAt}`,
    `Release tag: ${releaseTag}`,
    `Commit: ${commit}`,
    `Runtime asset/source: ${assetSource}`,
    `Verdict: ${summary.label}`,
    "",
    "## Final RC Decision",
    "",
    summary.summary,
    "",
    `Next action: ${summary.nextAction}`,
    "",
    "## Build Metadata",
    "",
    ...metadataLines,
    "",
    "## Review Coverage",
    "",
    `Accepted reviews: ${summary.acceptedReviews}/${summary.requiredProof}`,
    `Reviewed required proof: ${summary.reviewedRequiredProof}/${summary.requiredProof}`,
    "",
    "## Blockers",
    "",
    ...(summary.blockers.length ? summary.blockers.map((item) => `- ${item}`) : ["- None"]),
    "",
    "## Warnings",
    "",
    ...(summary.warnings.length ? summary.warnings.map((item) => `- ${item}`) : ["- None"]),
    "",
    "## Release Evidence Snapshot",
    "",
    ...(evidenceLines.length ? evidenceLines : ["- No release evidence records were visible at export time."]),
    "",
    "## Tag Checklist",
    "",
    tagChecklist.markdown,
  ].join("\n");

  return {
    filename: `${safeSlug(project.id)}-${safeSlug(releaseTag === "not provided" ? `release-note-${generatedAt.slice(0, 10)}` : releaseTag)}-release-note.md`,
    markdown,
  };
};
