import type { Project, Relationship } from "@/shared/lib/model";
import type { ID } from "@/shared/api/types";
import { asArray } from "@/shared/lib/safeData";
import { mockAIActions, mockCaptureItems, mockDocumentationItems, mockOperatingLog, mockReviewQueueItems } from "@/shared/lib/mock-data";
import { getArchitectureModelsForProject, getBuildsForProject, getChecksForProject, getContextPacksForProject, getEvidenceForProject, getInitiativesForProject, getKnowledgeForProject, getRegressionsForProject, getRelationshipsForProject, getSnapshotsForProject } from "@/shared/lib/projectbrainSelectors";
import { getActiveProjectSkills, getSkillNames } from "@/shared/lib/codexSkills";
import { getBuildLoopStatus } from "@/shared/lib/buildLoop";

const toFeatureGroups = (project: Project) => asArray(project.featureGroups);

export type SearchResult = {
  id: string;
  type:
    | "feature"
    | "bug"
    | "task"
    | "decision"
    | "memoryRule"
    | "check"
    | "snapshot"
    | "knowledge"
    | "build"
    | "buildJournal"
    | "regressionMemory"
    | "relationship"
    | "evidence"
    | "capture"
    | "reviewQueue"
    | "reviewDecisionReceipt"
    | "releaseArchive"
    | "aiAction"
    | "documentation"
    | "operatingLog"
    | "initiative"
    | "architecture"
    | "contextPack"
    | "brainstorm"
    | "source"
    | "mediaAsset"
    | "repoBlueprint"
    | "repoExpansionBrief"
    | "repoDeliveryPackage"
    | "repoWorkPlan"
    | "repoStateSnapshot"
    | "repositoryIntake"
    | "codexHandoff"
    | "handoffReview"
    | "executionFeedback"
    | "sessionPack"
    | "browserBridge"
    | "guidedSession"
    | "buildLoop"
    | "codexSkill";
  label: string;
  projectId: string;
  route: string;
  description: string;
  trustSource?: string;
};


const projectRelationshipsToSearchResult = (relationships: Relationship[], projectId: ID): SearchResult[] =>
  relationships.map((relationship) => ({
    id: relationship.id,
    type: "relationship",
    label: `${relationship.from} -> ${relationship.to}`,
    projectId,
    route: `/projects/${projectId}/relationships`,
    description: relationship.rationale,
  }));

const getBugSearchItems = (project: Project) =>
  toFeatureGroups(project).flatMap((group) =>
    asArray(group.features).flatMap((feature) =>
      asArray(feature.bugs).map((bug) => ({
        id: bug.id,
        type: "bug" as const,
        label: bug.title,
        projectId: project.id,
        route: `/projects/${project.id}/bugs`,
        description: `${feature.id} | ${bug.status}`,
      })),
    ),
  );

const getTaskSearchItems = (project: Project) =>
  toFeatureGroups(project).flatMap((group) =>
    asArray(group.features).flatMap((feature) =>
      asArray(feature.tasks).map((task) => ({
        id: task.id,
        type: "task" as const,
        label: task.title,
        projectId: project.id,
        route: `/projects/${project.id}/tasks`,
        description: `${feature.id} | ${task.status}`,
      })),
    ),
  );

const getDecisionSearchItems = (project: Project) =>
  toFeatureGroups(project).flatMap((group) =>
    asArray(group.features).flatMap((feature) =>
      asArray(feature.decisions).map((decision) => ({
        id: decision.id,
        type: "decision" as const,
        label: decision.title,
        projectId: project.id,
        route: `/projects/${project.id}/decisions`,
        description: `${decision.status} | ${decision.context}`,
      })),
    ),
  );


export const buildProjectSearchResults = (project: Project): SearchResult[] => {
  const architectureModel = getArchitectureModelsForProject(project.id);
  const architectureModels = architectureModel ? [architectureModel] : [];
  const contextPacks = getContextPacksForProject(project.id);
  const checks = getChecksForProject(project.id);
  const knowledge = getKnowledgeForProject(project.id);
  const evidence = getEvidenceForProject(project.id);
  const builds = getBuildsForProject(project.id);
  const regressionMemory = getRegressionsForProject(project.id);
  const relationships = getRelationshipsForProject(project.id);
  const snapshots = getSnapshotsForProject(project.id);


    const allFeatures = toFeatureGroups(project).flatMap((group) => asArray(group.features));
    const featureIds = new Set(allFeatures.map((feature) => feature.id));
    const featureItems = allFeatures.map((feature) => ({
      id: feature.id,
      type: "feature" as const,
      label: feature.name,
      projectId: project.id,
      route: `/projects/${project.id}/features/${feature.id}`,
      description: feature.description,
    }));
    const bugItems = getBugSearchItems(project);
    const taskItems = getTaskSearchItems(project);
    const decisionItems = getDecisionSearchItems(project);

    const checkItems = checks
      .filter((check) => check.projectId === project.id)
      .map((check) => ({
        id: check.id,
        type: "check" as const,
        label: check.title,
        projectId: project.id,
        route: `/projects/${project.id}/checks`,
        description: check.detail,
        trustSource: check.trust.source,
      }));

    const evidenceItems = evidence
      .filter((entry) => entry.linkedEntity.type === "feature" && featureIds.has(entry.linkedEntity.id))
      .map((entry) => ({
        id: entry.id,
        type: "evidence" as const,
        label: entry.linkedEntity.label,
        projectId: project.id,
        route: entry.route || `/projects/${project.id}/checks`,
        description: `${entry.type} linked to ${entry.linkedEntity.type}`,
      }));

    const knowledgeItems = knowledge.map((entry) => ({
      id: entry.id,
      type: "knowledge" as const,
      label: entry.title,
      projectId: project.id,
      route: `/projects/${project.id}/knowledge`,
      description: entry.summary,
    }));

    const snapshotItems = snapshots
      .filter((snapshot) => snapshot.projectId === project.id)
      .map((snapshot) => ({
        id: snapshot.id,
        type: "snapshot" as const,
        label: `Snapshot ${snapshot.id}`,
        projectId: project.id,
        route: `/projects/${project.id}/snapshots/${snapshot.id}`,
        description: snapshot.summary,
      }));

    const regressionItems = regressionMemory
      .filter((entry) => entry.projectId === project.id)
      .map((entry) => ({
        id: entry.id,
        type: "regressionMemory" as const,
        label: `Regression ${entry.title}`,
        projectId: project.id,
        route: `/projects/${project.id}/regression-memory`,
        description: `${entry.timesOccurred}x since ${entry.firstSeen}`,
      }));

    const relationshipItems = projectRelationshipsToSearchResult(relationships, project.id);
    const contextPackItems = contextPacks
      .filter((pack) => pack.projectId === project.id)
      .map((pack) => ({
        id: pack.id,
        type: "contextPack" as const,
        label: pack.title,
        projectId: project.id,
        route: `/projects/${project.id}/context-packs`,
        description: `${pack.category} context pack • ${pack.quality.score}% quality`,
      }));
    const architectureItems = architectureModels
      .filter((model) => model.projectId === project.id)
      .map((model) => ({
        id: model.id,
        type: "architecture" as const,
        label: "Architecture map",
        projectId: project.id,
        route: `/projects/${project.id}/architecture`,
        description: model.summary,
      }));
    const captureItems = mockCaptureItems
      .filter((item) => item.projectId === project.id)
      .map((item) => ({
        id: item.id,
        type: "capture" as const,
        label: item.title,
        projectId: project.id,
        route: `/projects/${project.id}/capture`,
        description: `${item.sourceType} • ${item.classification}`,
      }));
    const reviewQueueItems = [...(project.starterReviewItems ?? []), ...mockReviewQueueItems.filter((item) => item.projectId === project.id)]
      .map((item) => ({
        id: item.id,
        type: "reviewQueue" as const,
        label: item.title,
        projectId: project.id,
        route: item.linkedGuidedSessionId ? `/projects/${project.id}/review-queue?reviewItemId=${encodeURIComponent(item.id)}` : `/projects/${project.id}/review-queue`,
        description: `${item.priority} • ${item.type}`,
      }));
    const aiActionItems = mockAIActions
      .filter((item) => item.projectId === project.id)
      .map((item) => ({
        id: item.id,
        type: "aiAction" as const,
        label: item.label,
        projectId: project.id,
        route: `/projects/${project.id}/ai-actions`,
        description: `${item.type} • outputs to ${item.outputDestination}`,
      }));
    const documentationItems = [...(project.starterDocumentationItems ?? []), ...mockDocumentationItems.filter((item) => item.projectId === project.id)]
      .map((item) => ({
        id: item.id,
        type: "documentation" as const,
        label: item.title,
        projectId: project.id,
        route: `/projects/${project.id}/documentation`,
        description: `${item.kind} | ${item.status}`,
      }));
    const initiativeItems = getInitiativesForProject(project.id)
      .map((item) => ({
        id: item.id,
        type: "initiative" as const,
        label: item.title,
        projectId: project.id,
        route: `/projects/${project.id}/initiatives`,
        description: `${item.status} | ${item.intent}`,
      }));
    const operatingLogItems = [...(project.starterOperatingLog ?? []), ...mockOperatingLog.filter((item) => item.projectId === project.id)]
      .map((item) => ({
        id: item.id,
        type: "operatingLog" as const,
        label: item.title,
        projectId: project.id,
        route: `/projects/${project.id}/operating-log`,
        description: `${item.type} • ${item.summary}`,
      }));
    const reviewDecisionReceiptItems = (project.reviewDecisionReceipts ?? [])
      .map((receipt) => ({
        id: receipt.id,
        type: "reviewDecisionReceipt" as const,
        label: receipt.summary,
        projectId: project.id,
        route: `/projects/${project.id}/history?entryId=${encodeURIComponent(`decision-receipt:${receipt.id}`)}`,
        description: [
          receipt.statusLabel,
          receipt.reviewTitle,
          receipt.mode,
          receipt.confidenceLabel,
          receipt.riskNote,
          ...receipt.affectedAreas,
          ...receipt.stateDelta,
          ...receipt.proofTrail,
        ].join(" - "),
      }));
    const releaseArchiveItems = (project.releaseArchiveRecords ?? [])
      .filter((record) => !record.archived)
      .map((record) => ({
        id: record.id,
        type: "releaseArchive" as const,
        label: record.title,
        projectId: project.id,
        route: `/projects/${project.id}/history?entryId=${encodeURIComponent(`release-archive-saved:${record.id}`)}&proofFilter=release-proof&releaseEvidenceScope=operator`,
        description: [
          record.verdictLabel,
          record.status,
          record.filename,
          record.tagChecklistFilename,
          `${record.evidenceRecordIds.length} evidence records`,
          ...record.buildMetadata.map((item) => `${item.label}: ${item.value}`),
        ].join(" - "),
      }));
    const buildItems = builds
      .filter((entry) => entry.projectId === project.id)
      .map((entry) => ({
        id: entry.id,
        type: "buildJournal" as const,
        label: entry.goal,
        projectId: project.id,
        route: `/projects/${project.id}/builds`,
        description: `${entry.status} | ${entry.source}`,
      }));
    const brainstormItems = (project.brainstorms ?? []).map((session) => ({
      id: session.id,
      type: "brainstorm" as const,
      label: session.title,
      projectId: project.id,
      route: `/projects/${project.id}/brainstorm?sessionId=${session.id}`,
      description: `${session.scope} | ${session.mode} | ${session.status}`,
    }));
    const sourceItems = (project.sourceLibrary ?? []).map((source) => ({
      id: source.id,
      type: "source" as const,
      label: source.title,
      projectId: project.id,
      route: `/projects/${project.id}/source-library`,
      description: `${source.kind} | ${source.status} | ${source.summary}`,
    }));
    const mediaAssetItems = (project.mediaAssets ?? []).map((asset) => ({
      id: asset.id,
      type: "mediaAsset" as const,
      label: asset.filename,
      projectId: project.id,
      route: `/projects/${project.id}/source-library`,
      description: `${asset.assetType} • ${asset.description}`,
    }));
    const repoBlueprintItems = (project.repoBlueprints ?? []).map((blueprint) => ({
      id: blueprint.id,
      type: "repoBlueprint" as const,
      label: blueprint.title,
      projectId: project.id,
      route: `/projects/${project.id}/repo-builder#repository-intake`,
      description: `${blueprint.status} | ${blueprint.artifacts.length} artifacts | ${blueprint.implementationSlices.length} slices`,
    }));
    const repoExpansionBriefItems = (project.repoExpansionBriefs ?? []).map((brief) => ({
      id: brief.id,
      type: "repoExpansionBrief" as const,
      label: brief.title,
      projectId: project.id,
      route: `/projects/${project.id}/repo-builder`,
      description: `${brief.status} | ${brief.expansionType} | ${brief.repositoryChanges.length} repo changes`,
    }));
    const repoDeliveryPackageItems = (project.repoDeliveryPackages ?? []).map((deliveryPackage) => ({
      id: deliveryPackage.id,
      type: "repoDeliveryPackage" as const,
      label: deliveryPackage.title,
      projectId: project.id,
      route: `/projects/${project.id}/repo-builder`,
      description: `${deliveryPackage.status} | ${deliveryPackage.packageType} | ${deliveryPackage.fileManifest.length} files`,
    }));
    const repoWorkPlanItems = (project.repoWorkPlans ?? []).map((plan) => ({
      id: plan.id,
      type: "repoWorkPlan" as const,
      label: plan.title,
      projectId: project.id,
      route: `/projects/${project.id}/repo-builder`,
      description: `${plan.status} | ${plan.scope} | ${plan.roadmapItems.length} roadmap items`,
    }));
    const repoStateSnapshotItems = (project.repoStateSnapshots ?? []).map((snapshot) => ({
      id: snapshot.id,
      type: "repoStateSnapshot" as const,
      label: snapshot.title,
      projectId: project.id,
      route: `/projects/${project.id}/repo-builder`,
      description: `${snapshot.status} | ${snapshot.gaps.length} gaps | ${snapshot.plannedFiles.length} planned files`,
    }));

    const repositoryIntakeItems = (project.repositoryIntakes ?? []).map((intake) => ({
      id: intake.id,
      type: "repositoryIntake" as const,
      label: intake.title,
      projectId: project.id,
      route: `/projects/${project.id}/repo-builder`,
      description: [
        `${intake.status} - ${intake.sourceType}`,
        `${intake.parsedEntries.length} imported entries`,
        `${intake.gaps.length} repo gaps`,
        ...intake.detectedFrameworks,
        ...intake.parsedEntries.slice(0, 12).map((entry) => entry.path),
        ...intake.gaps.map((gap) => gap.title),
        ...getSkillNames(intake.linkedSkillIds),
      ].join(" - "),
    }));

    const codexHandoffItems = (project.codexHandoffs ?? []).filter((handoff) => !handoff.archived).map((handoff) => ({
      id: handoff.id,
      type: "codexHandoff" as const,
      label: handoff.title,
      projectId: project.id,
      route: `/projects/${project.id}/handoffs`,
      description: [
        `${handoff.sourceType} handoff`,
        `${handoff.qualityScore.score}% quality`,
        handoff.objective,
        ...handoff.allowedFiles.slice(0, 12),
        ...getSkillNames(handoff.linkedSkillIds),
        ...handoff.warnings,
      ].join(" - "),
    }));

    const handoffReviewItems = (project.handoffReviews ?? []).filter((review) => !review.archived).map((review) => ({
      id: review.id,
      type: "handoffReview" as const,
      label: review.title,
      projectId: project.id,
      route: `/projects/${project.id}/handoffs`,
      description: [
        `decision ${review.decision}`,
        `recommended ${review.recommendedReviewDecision}`,
        `risk ${review.riskSummary.highestRisk}`,
        `validation ${review.validationCoverage.coverageScore}%`,
        ...review.simulatedFileImpacts.slice(0, 12).map((impact) => impact.path),
        ...review.missingSafeguards,
      ].join(" - "),
    }));

    const executionFeedbackItems = (project.codexExecutionFeedback ?? []).filter((feedback) => !feedback.archived).map((feedback) => ({
      id: feedback.id,
      type: "executionFeedback" as const,
      label: feedback.title,
      projectId: project.id,
      route: `/projects/${project.id}/execution-feedback`,
      description: [
        `outcome ${feedback.outcome}`,
        `evidence ${feedback.evidenceStatus}`,
        `completeness ${feedback.completenessScore}%`,
        feedback.summary,
        ...feedback.changedFiles.slice(0, 14).map((file) => file.path),
        ...feedback.validationResults.slice(0, 8).map((item) => item.command),
        ...feedback.unresolvedIssues,
        ...feedback.followUps.map((item) => item.title),
      ].join(" - "),
    }));

    const sessionPackItems = (project.codexSessionPacks ?? []).filter((pack) => !pack.archived).map((pack) => ({
      id: pack.id,
      type: "sessionPack" as const,
      label: pack.title,
      projectId: project.id,
      route: `/projects/${project.id}/session-packs`,
      description: [
        `${pack.qualityScore.score}% quality`,
        pack.objective,
        "codex-session-pack.md",
        "codex-session-pack.json",
        "allowed-files.txt",
        "forbidden-changes.md",
        "validation-plan.md",
        "rollback-plan.md",
        "feedback-template.md",
        "README_RUN_THIS_CODEX_SESSION.md",
        "importable-feedback-template.txt",
        ...pack.allowedFiles.slice(0, 14),
        ...pack.forbiddenChanges.slice(0, 8),
        ...pack.rollbackPlan.slice(0, 8),
        ...getSkillNames(pack.linkedSkillIds),
        ...pack.validationPlan.requiredCommands.slice(0, 8),
        pack.feedbackTemplate.finalReportTemplate,
        ...pack.warnings,
      ].join(" - "),
    }));

    const browserBridgeItems = (project.browserBridgeSessions ?? []).filter((session) => !session.archived).map((session) => ({
      id: session.id,
      type: "browserBridge" as const,
      label: session.title,
      projectId: project.id,
      route: `/projects/${project.id}/browser-bridge`,
      description: [
        `target ${session.target}`,
        `status ${session.status}`,
        `session pack ${session.linkedSessionPackId}`,
        session.linkedFeedbackId ? `feedback ${session.linkedFeedbackId}` : "feedback not created",
        "No API cost browser bridge",
        "Uses your browser session",
        "Execution evidence still requires review",
      ].join(" - "),
    }));

    const guidedSessionItems = (project.guidedWorkSessions ?? []).filter((session) => session.status !== "archived").map((session) => ({
      id: session.id,
      type: "guidedSession" as const,
      label: session.title,
      projectId: project.id,
      route: `/projects/${project.id}/history`,
      description: [
        "Guided work session evidence",
        `closure ${session.closureState ?? "needs-review"}`,
        session.phaseLabel,
        session.sourceLabel,
        session.evidenceNote,
        `${session.completedChecklistIds.length}/${session.checklist.length} checklist items`,
        ...session.validationCommands,
      ].join(" - "),
    }));

    const buildLoopStatus = getBuildLoopStatus(project);
    const buildLoopItems = [{
      id: `build-loop-${project.id}`,
      type: "buildLoop" as const,
      label: `${project.name} Build Loop`,
      projectId: project.id,
      route: `/projects/${project.id}/build-loop`,
      description: [
        `phase ${buildLoopStatus.phaseLabel}`,
        `recommended ${buildLoopStatus.recommendedAction.label}`,
        `${buildLoopStatus.repoGaps.length} open gaps`,
        `${buildLoopStatus.risks.length} risks`,
        buildLoopStatus.latestHandoff?.title ?? "",
        buildLoopStatus.latestReview?.title ?? "",
        buildLoopStatus.latestFeedback?.title ?? "",
      ].join(" - "),
    }];

    const codexSkillItems = getActiveProjectSkills(project).map((skill) => ({
      id: skill.id,
      type: "codexSkill" as const,
      label: skill.name,
      projectId: project.id,
      route: `/projects/${project.id}/skills`,
      description: `${skill.category} - ${skill.description} - ${skill.tags.join(", ")}`,
    }));

    return [
      ...featureItems,
      ...bugItems,
      ...taskItems,
      ...decisionItems,
      ...checkItems,
      ...evidenceItems,
      ...knowledgeItems,
      ...snapshotItems,
      ...regressionItems,
      ...relationshipItems,
      ...contextPackItems,
      ...architectureItems,
      ...captureItems,
      ...reviewQueueItems,
      ...aiActionItems,
      ...documentationItems,
      ...initiativeItems,
      ...operatingLogItems,
      ...reviewDecisionReceiptItems,
      ...releaseArchiveItems,
      ...buildItems,
      ...brainstormItems,
      ...sourceItems,
      ...mediaAssetItems,
      ...repoBlueprintItems,
      ...repoExpansionBriefItems,
      ...repoDeliveryPackageItems,
      ...repoWorkPlanItems,
      ...repoStateSnapshotItems,
      ...repositoryIntakeItems,
      ...codexHandoffItems,
      ...handoffReviewItems,
      ...executionFeedbackItems,
      ...sessionPackItems,
      ...browserBridgeItems,
      ...guidedSessionItems,
      ...buildLoopItems,
      ...codexSkillItems,
    ];
};

