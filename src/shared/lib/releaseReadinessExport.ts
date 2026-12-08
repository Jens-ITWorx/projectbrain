import type { Project } from "@/shared/lib/model";
import type { ReleaseCenterGuidanceItem } from "@/shared/lib/releaseCenterGuidance";
import type { ReleaseCenterImproveAction } from "@/shared/lib/releaseCenterImproveAction";
import type { ReleaseCenterQualityScore } from "@/shared/lib/releaseCenterQuality";
import type { ReleaseRcGoNoGoSummary } from "@/shared/lib/releaseRcGoNoGo";

export type ReleaseReadinessExport = {
  filename: string;
  markdown: string;
  summary: string;
};

const slugify = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80) || "project";

const guidanceLine = (item: ReleaseCenterGuidanceItem) =>
  `- ${item.label}: ${item.badge}. ${item.summary}${item.command ? ` Command: \`${item.command}\`` : ""}`;

export const buildReleaseReadinessExport = (
  project: Project,
  rcGoNoGo: ReleaseRcGoNoGoSummary,
  qualityScore: ReleaseCenterQualityScore,
  improveAction: ReleaseCenterImproveAction | undefined,
  guidanceItems: ReleaseCenterGuidanceItem[],
  createdAt: string,
): ReleaseReadinessExport => {
  const activeGuidance = guidanceItems.filter((item) => item.status !== "ready");
  const topGuidance = activeGuidance.length ? activeGuidance : guidanceItems;
  const filename = `${slugify(project.name)}-release-readiness-${createdAt.slice(0, 10)}.md`;
  const improveCommand = improveAction?.command ? `\nCommand:\n\n\`\`\`bash\n${improveAction.command}\n\`\`\`\n` : "";

  const markdown = [
    `# ${project.name} Release Readiness Summary`,
    "",
    `Generated: ${createdAt}`,
    "",
    "## RC Verdict",
    "",
    `- Decision: ${rcGoNoGo.label}`,
    `- Summary: ${rcGoNoGo.summary}`,
    `- Next action: ${rcGoNoGo.nextAction}`,
    `- Accepted reviews: ${rcGoNoGo.acceptedReviews}/${rcGoNoGo.requiredProof}`,
    "",
    "## Quality Score",
    "",
    `- Score: ${qualityScore.score}/${qualityScore.maxScore} (${qualityScore.percentage}%)`,
    `- Status: ${qualityScore.label}`,
    `- Summary: ${qualityScore.summary}`,
    "",
    ...qualityScore.dimensions.map((dimension) => `- ${dimension.label}: ${dimension.score}/${dimension.maxScore}. ${dimension.detail}`),
    "",
    "## Improve Score Action",
    "",
    improveAction
      ? [
          `- Action: ${improveAction.title}`,
          `- Impact: ${improveAction.impact}`,
          `- Route: ${improveAction.route}`,
          improveAction.secondaryRoute ? `- Secondary route: ${improveAction.secondaryRoute}` : undefined,
          improveCommand.trim() ? improveCommand.trim() : undefined,
        ].filter(Boolean).join("\n")
      : "No improve action remains. Recheck release readiness before tagging.",
    "",
    "## Active Proof Guidance",
    "",
    ...topGuidance.map(guidanceLine),
    "",
    "## Blockers",
    "",
    ...(rcGoNoGo.blockers.length ? rcGoNoGo.blockers.map((item) => `- ${item}`) : ["- No blockers reported."]),
    "",
    "## Warnings",
    "",
    ...(rcGoNoGo.warnings.length ? rcGoNoGo.warnings.map((item) => `- ${item}`) : ["- No warnings reported."]),
    "",
  ].join("\n");

  return {
    filename,
    markdown,
    summary: `${rcGoNoGo.label}. ${qualityScore.score}/${qualityScore.maxScore} quality. ${improveAction ? improveAction.title : "No improve action remains."}`,
  };
};
