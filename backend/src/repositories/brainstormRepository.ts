import type { Prisma } from "@prisma/client";
import { ApprovalState, EntityType, EvidenceStrength, FeatureLifecycle, FeatureStatus, ReviewStatus, VerificationState } from "@prisma/client";
import { markInitiativePlannedFromReview } from "./initiativesRepository.js";
import { prisma } from "../db/prisma.js";

export type BrainstormSessionDto = {
  id: string;
  projectId: string;
  title: string;
  prompt: string;
  scope: string;
  mode: string;
  status: string;
  targetEntityId?: string;
  targetEntityType?: string;
  generatedBy: string;
  contextSummary: string;
  ideas: unknown[];
  clusters: unknown[];
  outcomes: unknown[];
  selectedIdeaIds: string[];
  nextActions: string[];
  createdAt: string;
  updatedAt: string;
};

export type BrainstormConversionTarget = "feature" | "documentation" | "context_pack" | "blueprint_node" | "initiative";

export type BrainstormConversionResultDto = {
  success: true;
  message: string;
  target: BrainstormConversionTarget;
  brainstorm: BrainstormSessionDto;
  createdEntityId?: string;
  reviewItemId?: string;
  targetRoute?: string;
  affectedEntities: string[];
};

export type BrainstormReviewSyncResultDto = {
  applied: boolean;
  action: "accept" | "reject";
  reviewItemId: string;
  brainstormId?: string;
  acceptedTruthId?: string;
  affectedEntities: string[];
  message: string;
};

const toJson = (value: unknown): Prisma.InputJsonValue => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
const toArray = (value: Prisma.JsonValue | null | undefined): unknown[] => Array.isArray(value) ? value : [];
const toStringArray = (value: Prisma.JsonValue | null | undefined): string[] => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
const slugify = (value: string) => value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 56) || "brainstorm";

const getProject = async (projectIdOrSlug: string) => {
  const project = await prisma.project.findFirst({ where: { OR: [{ id: projectIdOrSlug }, { slug: projectIdOrSlug }, { readableId: projectIdOrSlug }], deletedAt: null }});
  if (!project) throw new Error(`Project '${projectIdOrSlug}' not found`);
  return project;
};

type BrainstormRecord = Prisma.BrainstormSessionGetPayload<{ include: { project: { select: { slug: true } } } }>;

const toDto = (session: BrainstormRecord): BrainstormSessionDto => ({
  id: session.id,
  projectId: session.project.slug,
  title: session.title,
  prompt: session.prompt,
  scope: session.scope,
  mode: session.mode,
  status: session.status,
  targetEntityId: session.targetEntityId ?? undefined,
  targetEntityType: session.targetEntityType ?? undefined,
  generatedBy: session.generatedBy,
  contextSummary: session.contextSummary,
  ideas: toArray(session.ideasJson),
  clusters: toArray(session.clustersJson),
  outcomes: toArray(session.outcomesJson),
  selectedIdeaIds: toStringArray(session.selectedIdeaIdsJson),
  nextActions: toStringArray(session.nextActionsJson),
  createdAt: session.createdAt.toISOString(),
  updatedAt: session.updatedAt.toISOString(),
});

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const getString = (value: unknown, fallback = ""): string => typeof value === "string" ? value : fallback;
const getNumber = (value: unknown, fallback = 72): number => typeof value === "number" && Number.isFinite(value) ? value : fallback;

const getSelectedIdeas = (session: BrainstormSessionDto) => {
  const selected = new Set(session.selectedIdeaIds);
  const ideas = session.ideas.filter(isRecord);
  const selectedIdeas = ideas.filter((idea) => selected.has(getString(idea.id)));
  return selectedIdeas.length ? selectedIdeas : ideas.slice(0, 3);
};

const getTopIdea = (session: BrainstormSessionDto): Record<string, unknown> | undefined =>
  [...getSelectedIdeas(session)].sort((left, right) => getNumber(right.score) - getNumber(left.score))[0];

const averageScore = (session: BrainstormSessionDto): number => {
  const ideas = session.ideas.filter(isRecord);
  if (!ideas.length) return 72;
  return Math.round(ideas.reduce((total, idea) => total + getNumber(idea.score), 0) / ideas.length);
};

const toSelectedIdeaMarkdown = (session: BrainstormSessionDto): string => {
  const selected = getSelectedIdeas(session);
  if (!selected.length) return "- No selected ideas yet.";
  return selected.map((idea) => `- **${getString(idea.title, "Idea")}** (${getNumber(idea.score)}/100): ${getString(idea.description, "No description.")}`).join("\n");
};

const markOutcomeConverted = (session: BrainstormSessionDto, target: BrainstormConversionTarget, targetRoute?: string) => {
  const outcomeTypeByTarget: Record<BrainstormConversionTarget, string[]> = {
    feature: ["feature_candidate", "implementation_slice"],
    documentation: ["documentation_candidate"],
    context_pack: ["context_pack_seed"],
    blueprint_node: ["documentation_candidate", "implementation_slice"],
    initiative: ["initiative_candidate", "implementation_slice"],
  };
  const targetTypes = outcomeTypeByTarget[target];
  return session.outcomes.map((outcome) => {
    if (!isRecord(outcome)) return outcome;
    const type = getString(outcome.type);
    if (!targetTypes.includes(type)) return outcome;
    return { ...outcome, conversionStatus: "converted", targetRoute };
  });
};

const findSession = async (projectId: string, brainstormId: string) =>
  prisma.brainstormSession.findFirst({
    where: { projectId, deletedAt: null, OR: [{ id: brainstormId }, { slug: brainstormId }, { readableId: brainstormId }] },
    include: { project: { select: { slug: true } } },
  });

export const listBrainstormsForProject = async (projectIdOrSlug: string): Promise<BrainstormSessionDto[]> => {
  const project = await getProject(projectIdOrSlug);
  const sessions = await prisma.brainstormSession.findMany({
    where: { projectId: project.id, deletedAt: null },
    include: { project: { select: { slug: true }}},
    orderBy: { updatedAt: "desc" },
  });
  return sessions.map(toDto);
};

export const createBrainstormForProject = async (projectIdOrSlug: string, input: {
  title: string;
  prompt: string;
  scope: string;
  mode: string;
  status?: string;
  targetEntityId?: string;
  targetEntityType?: string;
  generatedBy?: string;
  contextSummary?: string;
  ideas?: unknown[];
  clusters?: unknown[];
  outcomes?: unknown[];
  selectedIdeaIds?: string[];
  nextActions?: string[];
}): Promise<BrainstormSessionDto> => {
  const project = await getProject(projectIdOrSlug);
  const slugBase = slugify(input.title);
  const session = await prisma.brainstormSession.create({
    data: {
      projectId: project.id,
      slug: `${slugBase}-${Date.now().toString(36)}`,
      title: input.title,
      prompt: input.prompt,
      scope: input.scope,
      mode: input.mode,
      status: input.status ?? "exploring",
      targetEntityId: input.targetEntityId,
      targetEntityType: input.targetEntityType,
      generatedBy: input.generatedBy ?? "api",
      contextSummary: input.contextSummary ?? `${project.name} • ${input.scope}/${input.mode}`,
      ideasJson: toJson(input.ideas ?? []),
      clustersJson: toJson(input.clusters ?? []),
      outcomesJson: toJson(input.outcomes ?? []),
      selectedIdeaIdsJson: toJson(input.selectedIdeaIds ?? []),
      nextActionsJson: toJson(input.nextActions ?? []),
      metadataJson: toJson({ reviewBeforeTruth: true }),
    },
    include: { project: { select: { slug: true }}},
  });
  return toDto(session);
};

export const updateBrainstormForProject = async (projectIdOrSlug: string, brainstormId: string, input: Partial<{
  title: string;
  prompt: string;
  scope: string;
  mode: string;
  status: string;
  targetEntityId: string;
  targetEntityType: string;
  ideas: unknown[];
  clusters: unknown[];
  outcomes: unknown[];
  selectedIdeaIds: string[];
  nextActions: string[];
}>): Promise<BrainstormSessionDto | undefined> => {
  const project = await getProject(projectIdOrSlug);
  const existing = await prisma.brainstormSession.findFirst({ where: { projectId: project.id, OR: [{ id: brainstormId }, { slug: brainstormId }, { readableId: brainstormId }], deletedAt: null }});
  if (!existing) return undefined;
  const session = await prisma.brainstormSession.update({
    where: { id: existing.id },
    data: {
      title: input.title,
      prompt: input.prompt,
      scope: input.scope,
      mode: input.mode,
      status: input.status,
      targetEntityId: input.targetEntityId,
      targetEntityType: input.targetEntityType,
      ideasJson: input.ideas ? toJson(input.ideas) : undefined,
      clustersJson: input.clusters ? toJson(input.clusters) : undefined,
      outcomesJson: input.outcomes ? toJson(input.outcomes) : undefined,
      selectedIdeaIdsJson: input.selectedIdeaIds ? toJson(input.selectedIdeaIds) : undefined,
      nextActionsJson: input.nextActions ? toJson(input.nextActions) : undefined,
    },
    include: { project: { select: { slug: true }}},
  });
  return toDto(session);
};

const createReviewForConversion = async (projectId: string, projectSlug: string, session: BrainstormSessionDto, target: BrainstormConversionTarget, createdEntityId?: string, targetRoute?: string) => {
  const now = new Date();
  const readableTarget = target.replace("_", " ");
  const slug = `rq-brainstorm-${slugify(session.title)}-${target}-${now.getTime()}`;
  const record = await prisma.reviewQueueItem.create({
    data: {
      projectId,
      slug,
      readableId: slug,
      type: target === "feature" ? "feature" : target === "documentation" ? "documentation_update" : target === "context_pack" ? "knowledge" : target === "initiative" ? "initiative" : "documentation_update",
      title: `Review brainstorm conversion: ${session.title}`,
      description: `Brainstorm CPU proposes converting '${session.title}' into a ${readableTarget}.\n\nSelected ideas:\n${toSelectedIdeaMarkdown(session)}`,
      priority: target === "feature" ? "important" : "normal",
      status: ReviewStatus.pending,
      source: "brainstorm_cpu",
      confidence: averageScore(session),
      approvalState: ApprovalState.pending,
      evidenceStrength: EvidenceStrength.medium,
      verificationState: VerificationState.needs_evidence,
      suggestedAction: `Review the brainstorm output before accepting the ${readableTarget} as project truth.`,
      createdBy: "api",
      updatedBy: "api",
      sourceType: "brainstorm_cpu_conversion",
      createdEntityType: target === "feature" ? EntityType.feature : target === "documentation" ? EntityType.documentation_item : target === "context_pack" ? EntityType.context_pack : target === "initiative" ? EntityType.initiative : undefined,
      createdEntityId,
      targetEntityType: undefined,
      targetEntityId: session.id,
      payloadJson: toJson({ brainstormId: session.id, conversionTarget: target, createdEntityId, targetRoute, selectedIdeaIds: session.selectedIdeaIds }),
      provenanceJson: toJson({ createdFrom: "Brainstorm CPU conversion", projectSlug }),
    },
  });
  return record.slug ?? record.id;
};

export const convertBrainstormForProject = async (
  projectIdOrSlug: string,
  brainstormId: string,
  target: BrainstormConversionTarget,
): Promise<BrainstormConversionResultDto | undefined> => {
  const project = await getProject(projectIdOrSlug);
  const record = await findSession(project.id, brainstormId);
  if (!record) return undefined;
  const session = toDto(record);
  const topIdea = getTopIdea(session);
  const score = averageScore(session);
  const suffix = `${slugify(session.title)}-${Date.now().toString(36)}`;
  let createdEntityId: string | undefined;
  let targetRoute: string | undefined;

  if (target === "feature") {
    const group = await prisma.featureGroup.upsert({
      where: { projectId_slug: { projectId: project.id, slug: "brainstorm-lab" } },
      create: { projectId: project.id, slug: "brainstorm-lab", readableId: "brainstorm-lab", name: "Brainstorm Lab", description: "Feature candidates converted from Brainstorm CPU sessions.", focusArea: "Exploration" },
      update: {},
    });
    const feature = await prisma.feature.create({
      data: {
        projectId: project.id,
        featureGroupId: group.id,
        slug: `brainstorm-feature-${suffix}`,
        readableId: `brainstorm-feature-${suffix}`,
        name: session.title,
        description: getString(topIdea?.description, session.prompt),
        status: FeatureStatus.todo,
        lifecycle: FeatureLifecycle.feature_candidate,
        intent: `Converted from Brainstorm CPU session ${session.id}. Review before implementation.`,
        confidence: score,
        health: 70,
        approvalState: ApprovalState.pending,
        evidenceStrength: EvidenceStrength.medium,
        verificationState: VerificationState.needs_evidence,
        trustJson: toJson({ source: "brainstorm_cpu", confidence: score, brainstormId: session.id }),
        provenanceJson: toJson({ sourceBrainstormId: session.id, selectedIdeaIds: session.selectedIdeaIds }),
        sourceType: "brainstorm_cpu_conversion",
      },
    });
    createdEntityId = feature.slug ?? feature.id;
    targetRoute = `/projects/${project.slug}/features/${feature.slug ?? feature.id}`;
  }

  if (target === "documentation") {
    const doc = await prisma.documentationItem.create({
      data: {
        projectId: project.id,
        slug: `brainstorm-doc-${suffix}`,
        readableId: `brainstorm-doc-${suffix}`,
        title: `Brainstorm documentation seed: ${session.title}`,
        kind: "brainstorm_seed",
        status: "draft",
        approvalState: ApprovalState.pending,
        content: `# ${session.title}\n\n${session.prompt}\n\n## Selected ideas\n${toSelectedIdeaMarkdown(session)}\n`,
        metadataJson: toJson({ brainstormId: session.id, selectedIdeaIds: session.selectedIdeaIds }),
        provenanceJson: toJson({ source: "brainstorm_cpu_conversion" }),
        sourceType: "brainstorm_cpu_conversion",
      },
    });
    createdEntityId = doc.slug ?? doc.id;
    targetRoute = `/projects/${project.slug}/documentation`;
  }

  if (target === "context_pack") {
    const pack = await prisma.contextPack.create({
      data: {
        projectId: project.id,
        slug: `brainstorm-context-${suffix}`,
        readableId: `brainstorm-context-${suffix}`,
        title: `Brainstorm context: ${session.title}`,
        category: "brainstorm",
        summary: `Reusable context generated from Brainstorm CPU session '${session.title}'.`,
        generatedBy: "brainstorm_cpu",
        confidence: score,
        approvalState: ApprovalState.pending,
        qualityJson: toJson({ coverage: score, reviewBeforeTruth: true }),
        trustJson: toJson({ source: "brainstorm_cpu", brainstormId: session.id }),
        provenanceJson: toJson({ selectedIdeaIds: session.selectedIdeaIds }),
        sourceType: "brainstorm_cpu_conversion",
        sections: {
          create: [
            { projectId: project.id, slug: "selected-ideas", title: "Selected ideas", sectionType: "signals", orderIndex: 1, contentJson: toJson(getSelectedIdeas(session)) },
            { projectId: project.id, slug: "outcomes", title: "Outcome candidates", sectionType: "outcomes", orderIndex: 2, contentJson: toJson(session.outcomes) },
            { projectId: project.id, slug: "next-actions", title: "Next actions", sectionType: "actions", orderIndex: 3, contentJson: toJson(session.nextActions) },
          ],
        },
      },
    });
    createdEntityId = pack.slug ?? pack.id;
    targetRoute = `/projects/${project.slug}/context-packs`;
  }

  if (target === "initiative") {
    const initiative = await prisma.initiative.create({
      data: {
        projectId: project.id,
        slug: `brainstorm-initiative-${suffix}`,
        readableId: `brainstorm-initiative-${suffix}`,
        title: `Brainstorm initiative: ${session.title}`,
        intent: `${session.prompt}\n\nSelected ideas:\n${toSelectedIdeaMarkdown(session)}`,
        status: "proposed",
        priority: getSelectedIdeas(session).some((idea) => getString(idea.impact) === "high") ? "important" : "normal",
        confidence: score,
        sourceBrainstormId: session.id,
        featureIdsJson: toJson([]),
        approvalState: ApprovalState.pending,
        metadataJson: toJson({ sourceBrainstormId: session.id, selectedIdeaIds: session.selectedIdeaIds, reviewBeforeTruth: true }),
        provenanceJson: toJson({ source: "brainstorm_cpu_conversion" }),
      },
    });
    createdEntityId = initiative.slug ?? initiative.id;
    targetRoute = `/projects/${project.slug}/initiatives`;
  }

  if (target === "blueprint_node") {
    createdEntityId = `blueprint-seed-${suffix}`;
    targetRoute = `/projects/${project.slug}/blueprint?brainstormId=${session.id}`;
  }

  const reviewItemId = await createReviewForConversion(project.id, project.slug, session, target, createdEntityId, targetRoute);
  const updatedSession = await prisma.brainstormSession.update({
    where: { id: record.id },
    data: {
      status: "converted",
      outcomesJson: toJson(markOutcomeConverted(session, target, targetRoute)),
      metadataJson: toJson({ reviewBeforeTruth: true, lastConversionTarget: target, lastConvertedEntityId: createdEntityId, lastReviewItemId: reviewItemId }),
    },
    include: { project: { select: { slug: true }}},
  });
  await prisma.operatingLogEntry.create({
    data: {
      projectId: project.id,
      slug: `log-brainstorm-conversion-${suffix}`,
      readableId: `log-brainstorm-conversion-${suffix}`,
      type: "brainstorm conversion",
      title: `Brainstorm converted: ${session.title}`,
      summary: `Brainstorm CPU converted selected ideas into ${target.replace("_", " ")} and queued review before truth.`,
      linkedEntityIdsJson: toJson([session.id, reviewItemId, createdEntityId].filter(Boolean)),
      source: "brainstorm_cpu",
      importance: target === "feature" ? "important" : "normal",
      payloadJson: toJson({ target, targetRoute }),
      provenanceJson: toJson({ sourceBrainstormId: session.id }),
    },
  });

  return {
    success: true,
    message: `Brainstorm '${session.title}' converted to ${target.replace("_", " ")} candidate and queued for review.`,
    target,
    brainstorm: toDto(updatedSession),
    createdEntityId,
    reviewItemId,
    targetRoute,
    affectedEntities: [session.id, reviewItemId, createdEntityId].filter((item): item is string => Boolean(item)),
  };
};

export const syncBrainstormReviewAction = async (
  projectIdOrSlug: string,
  reviewItemId: string,
  action: "accept" | "reject",
): Promise<BrainstormReviewSyncResultDto | undefined> => {
  const project = await getProject(projectIdOrSlug);
  const review = await prisma.reviewQueueItem.findFirst({
    where: { projectId: project.id, deletedAt: null, OR: [{ id: reviewItemId }, { slug: reviewItemId }, { readableId: reviewItemId }] },
  });
  if (!review) return undefined;
  if (review.source !== "brainstorm_cpu" && review.sourceType !== "brainstorm_cpu_conversion") return undefined;
  const payload = isRecord(review.payloadJson) ? review.payloadJson : {};
  const brainstormId = getString(payload.brainstormId, review.targetEntityType === EntityType.brainstorm_session ? review.targetEntityId ?? "" : "");
  const affectedEntities = [review.slug ?? review.id];

  if (brainstormId) {
    await prisma.brainstormSession.updateMany({
      where: { projectId: project.id, OR: [{ id: brainstormId }, { slug: brainstormId }, { readableId: brainstormId }] },
      data: { status: action === "accept" ? "converted" : "shortlisted" },
    });
    affectedEntities.push(brainstormId);
  }

  if (action === "accept" && getString(payload.conversionTarget) === "initiative" && review.createdEntityId) {
    const plannedInitiativeId = await markInitiativePlannedFromReview(project.id, review.createdEntityId, review.slug ?? review.id);
    if (plannedInitiativeId) affectedEntities.push(plannedInitiativeId);
  }

  let acceptedTruthId: string | undefined;
  if (action === "accept") {
    const existing = await prisma.acceptedTruthItem.findFirst({ where: { projectId: project.id, sourceReviewItemId: review.id, deletedAt: null } });
    if (existing) acceptedTruthId = existing.slug ?? existing.id;
    else {
      const now = new Date();
      const slug = `truth-brainstorm-${slugify(review.title)}-${now.getTime()}`;
      const truth = await prisma.acceptedTruthItem.create({
        data: {
          projectId: project.id,
          slug,
          readableId: slug,
          sourceReviewItemId: review.id,
          kind: review.type === "documentation_update" ? "documentation" : review.type,
          title: review.title,
          summary: review.description,
          status: "accepted",
          source: "brainstorm_cpu",
          confidence: review.confidence,
          approvalState: ApprovalState.approved,
          evidenceStrength: review.evidenceStrength,
          verificationState: VerificationState.verified,
          payloadJson: toJson({
            reviewItemId: review.id,
            brainstormId,
            conversionTarget: payload.conversionTarget,
            createdEntityId: payload.createdEntityId,
            targetRoute: payload.targetRoute,
            candidateSummary: review.description,
            nextAction: action === "accept" ? "Use this accepted brainstorm truth in context packs, roadmap, blueprint docs, or implementation planning." : undefined,
          }),
          provenanceJson: toJson({
            createdFrom: "Brainstorm CPU review acceptance",
            reviewSource: review.source,
            reviewSourceType: review.sourceType,
            reviewTargetEntityType: review.targetEntityType,
            reviewTargetEntityId: review.targetEntityId,
          }),
          verifiedAt: now,
          verifiedBy: "api",
        },
      });
      acceptedTruthId = truth.slug ?? truth.id;
    }
    if (acceptedTruthId) affectedEntities.push(acceptedTruthId);
  }

  await prisma.operatingLogEntry.create({
    data: {
      projectId: project.id,
      slug: `log-brainstorm-review-${slugify(review.title)}-${Date.now()}`,
      readableId: `log-brainstorm-review-${slugify(review.title)}-${Date.now()}`,
      type: "brainstorm review sync",
      title: `Brainstorm review ${action === "accept" ? "accepted" : "rejected"}`,
      summary: action === "accept" ? "Accepted brainstorm conversion was materialized as accepted truth." : "Rejected brainstorm conversion was returned to shortlist state.",
      linkedEntityIdsJson: toJson(affectedEntities),
      source: "brainstorm_cpu",
      importance: action === "accept" ? "important" : "normal",
      payloadJson: toJson({ action, brainstormId, acceptedTruthId }),
      provenanceJson: toJson({ reviewItemId: review.id }),
    },
  });

  return {
    applied: true,
    action,
    reviewItemId: review.slug ?? review.id,
    brainstormId,
    acceptedTruthId,
    affectedEntities,
    message: action === "accept" ? "Brainstorm review accepted and materialized as accepted truth." : "Brainstorm review rejected and brainstorm returned to shortlist state.",
  };
};
