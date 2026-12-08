import type {
  BrainstormCluster,
  BrainstormIdea,
  BrainstormMode,
  BrainstormOutcome,
  BrainstormScope,
  BrainstormSeed,
  BrainstormSession,
  Feature,
  FeatureGroup,
  Project,
} from "@/shared/lib/model";

export const brainstormScopeOptions: Array<{ value: BrainstormScope; label: string; description: string }> = [
  { value: "project", label: "Whole project", description: "Explore a complete new product, tool, platform, or project direction." },
  { value: "feature", label: "Specific feature", description: "Brainstorm a concrete function inside an existing project." },
  { value: "component", label: "Component / UX part", description: "Explore one UI area, workflow, screen, or component." },
  { value: "architecture", label: "Architecture", description: "Explore technical approaches, trade-offs, risks, and system shape." },
  { value: "documentation", label: "Documentation", description: "Explore how an idea should be specified, documented, and turned into context." },
  { value: "research", label: "Research", description: "Explore unknowns, options, assumptions, and questions before committing." },
];

export const brainstormModeOptions: Array<{ value: BrainstormMode; label: string; description: string }> = [
  { value: "diverge", label: "Diverge", description: "Generate many angles and deliberately widen the option space." },
  { value: "structure", label: "Structure", description: "Cluster a rough idea into logical parts, documents, and flows." },
  { value: "stress-test", label: "Stress-test", description: "Search for risks, weak assumptions, edge cases, and failure modes." },
  { value: "implementation", label: "Implementation", description: "Translate an idea into implementable slices and feature candidates." },
  { value: "naming", label: "Naming", description: "Explore labels, concepts, UX names, and product-language fit." },
  { value: "roadmap", label: "Roadmap", description: "Turn an idea into phases, milestones, and next useful actions." },
];

const nowIso = () => new Date().toISOString();

const slugify = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "brainstorm";

const keywordIncludes = (haystack: string, needles: string[]) => needles.some((needle) => haystack.includes(needle));

const inferAngles = (seed: BrainstormSeed) => {
  const prompt = `${seed.title} ${seed.prompt}`.toLowerCase();
  const angles: BrainstormIdea["angle"][] = ["core", "ux", "technical", "risk", "implementation", "growth"];
  if (keywordIncludes(prompt, ["ai", "context", "brain", "automation", "agent"])) return ["core", "technical", "risk", "implementation", "ux", "wildcard"] as const;
  if (keywordIncludes(prompt, ["mobile", "app", "user", "screen", "flow"])) return ["ux", "core", "implementation", "growth", "risk", "wildcard"] as const;
  if (keywordIncludes(prompt, ["database", "api", "backend", "docker", "architecture"])) return ["technical", "risk", "implementation", "core", "growth", "wildcard"] as const;
  return angles;
};

const titleFragments: Record<BrainstormIdea["angle"], string[]> = {
  core: ["Core loop", "Primary value", "Minimal winning version", "North-star concept"],
  ux: ["Guided flow", "User-facing workspace", "Progressive reveal", "Decision-first interface"],
  technical: ["Data backbone", "Composable engine", "Traceable state model", "Automation contract"],
  risk: ["Assumption check", "Failure-mode review", "Scope guardrail", "Quality gate"],
  growth: ["Expansion path", "Template library", "Reusable pattern", "Ecosystem hook"],
  wildcard: ["Unexpected angle", "Radical simplification", "Delight layer", "Alternate metaphor"],
  implementation: ["First vertical slice", "Conversion path", "Action pipeline", "Review-gated output"],
};

const angleDescriptions: Record<BrainstormIdea["angle"], string> = {
  core: "Define the simplest version of the idea that already proves the value without turning into a sprawling system.",
  ux: "Make the idea feel usable by turning it into clear steps, states, entry points, and next actions.",
  technical: "Give the idea a durable technical shape with explicit state, contracts, persistence, and integration boundaries.",
  risk: "Identify where the idea could become vague, too broad, unreviewable, expensive, or hard to maintain.",
  growth: "Create a safe expansion path so the idea can grow after the first version without being overbuilt on day one.",
  wildcard: "Explore a less obvious interpretation that could make the concept more original or dramatically simpler.",
  implementation: "Translate the idea into an implementable slice that can become a feature, blueprint node, or review-gated task.",
};

const createIdea = (seed: BrainstormSeed, index: number, angle: BrainstormIdea["angle"], project: Project): BrainstormIdea => {
  const fragments = titleFragments[angle];
  const fragment = fragments[index % fragments.length];
  const title = `${fragment}: ${seed.title || project.name}`;
  const highImpact = angle === "core" || angle === "implementation" || angle === "technical";
  const mediumEffort = angle === "technical" || angle === "growth";
  return {
    id: `idea-${slugify(seed.title)}-${angle}-${index + 1}`,
    title,
    description: `${angleDescriptions[angle]} Use this for: ${seed.prompt.trim() || seed.title}.`,
    angle,
    score: Math.min(96, 68 + index * 3 + (highImpact ? 10 : 0) - (angle === "wildcard" ? 4 : 0)),
    effort: mediumEffort ? "medium" : angle === "wildcard" ? "low" : "low",
    impact: highImpact ? "high" : angle === "risk" ? "medium" : "medium",
    confidence: Math.min(92, 62 + index * 4 + (seed.prompt.length > 80 ? 10 : 0)),
    status: index < 3 ? "promising" : "raw",
    rationale: `Relevant because ${project.name} needs ideas that can be reviewed, structured, and converted without becoming untraceable project truth.`,
    nextStep: angle === "implementation"
      ? "Convert this into a feature candidate or blueprint documentation node."
      : angle === "risk"
        ? "Turn the assumptions into review checks or do-not-break rules."
        : "Keep, combine, or refine this idea into a selected outcome.",
  };
};

export const createBrainstormSession = (
  project: Project,
  seed: BrainstormSeed,
  generatedBy: BrainstormSession["generatedBy"] = "manual",
): BrainstormSession => {
  const timestamp = nowIso();
  const angles = inferAngles(seed);
  const ideas = angles.map((angle, index) => createIdea(seed, index, angle, project));
  const selectedIdeaIds = ideas.filter((idea) => idea.status === "promising").slice(0, 3).map((idea) => idea.id);
  const clusters: BrainstormCluster[] = [
    {
      id: `cluster-${slugify(seed.title)}-core`,
      title: "Core value + UX shape",
      summary: "Ideas that explain what the user gets and how the experience should feel.",
      ideaIds: ideas.filter((idea) => ["core", "ux", "wildcard"].includes(idea.angle)).map((idea) => idea.id),
      recommendedAction: "Use this cluster to shape the product story, first screen, and setup/launchpad entry points.",
    },
    {
      id: `cluster-${slugify(seed.title)}-execution`,
      title: "Implementation + quality path",
      summary: "Ideas that can become features, architecture notes, review checks, or blueprint documents.",
      ideaIds: ideas.filter((idea) => ["technical", "risk", "implementation", "growth"].includes(idea.angle)).map((idea) => idea.id),
      recommendedAction: "Convert the best implementation idea into a feature candidate and keep the risk idea as a review gate.",
    },
  ];

  return {
    id: `bs-${slugify(seed.title)}-${Date.now().toString(36)}`,
    projectId: project.id,
    title: seed.title.trim() || `Brainstorm for ${project.name}`,
    prompt: seed.prompt.trim() || seed.title,
    scope: seed.scope,
    mode: seed.mode,
    status: "exploring",
    targetEntityId: seed.targetEntityId,
    targetEntityType: seed.targetEntityType,
    createdAt: timestamp,
    updatedAt: timestamp,
    generatedBy,
    contextSummary: `${project.name} • ${project.domain} • ${project.dna.maturityStage} • ${seed.scope}/${seed.mode}`,
    ideas,
    clusters,
    outcomes: [
      {
        id: `outcome-${slugify(seed.title)}-feature`,
        title: `${seed.title || project.name} feature candidate`,
        type: seed.scope === "project" ? "project_candidate" : "feature_candidate",
        summary: `Convert the strongest selected idea into a review-gated ${seed.scope === "project" ? "project direction" : "feature candidate"}.`,
        sourceIdeaIds: selectedIdeaIds,
        conversionStatus: "candidate",
      },
      {
        id: `outcome-${slugify(seed.title)}-docs`,
        title: "Blueprint documentation seed",
        type: "documentation_candidate",
        summary: "Create or refresh a blueprint/documentation node so this brainstorm becomes durable context.",
        sourceIdeaIds: selectedIdeaIds.slice(0, 2),
        conversionStatus: "candidate",
      },
      {
        id: `outcome-${slugify(seed.title)}-context`,
        title: "Context pack seed",
        type: "context_pack_seed",
        summary: "Package the selected ideas as reusable context for future prompts, handoffs and blueprint generation.",
        sourceIdeaIds: selectedIdeaIds.slice(0, 3),
        conversionStatus: "candidate",
      },
      {
        id: `outcome-${slugify(seed.title)}-slice`,
        title: "Implementation slice",
        type: "implementation_slice",
        summary: "Turn the highest-scoring selected idea into a first build slice with review-gated acceptance criteria.",
        sourceIdeaIds: selectedIdeaIds.slice(0, 1),
        conversionStatus: "candidate",
      },
      {
        id: `outcome-${slugify(seed.title)}-initiative`,
        title: "Roadmap initiative",
        type: "initiative_candidate",
        summary: "Merge the strongest selected ideas into a roadmap-level initiative that can coordinate features, docs and delivery work.",
        sourceIdeaIds: selectedIdeaIds.slice(0, 3),
        conversionStatus: "candidate",
      },
    ],
    selectedIdeaIds,
    nextActions: [
      "Select the best 1-3 ideas and reject noisy options.",
      "Convert the strongest selected idea into a feature candidate or project draft.",
      "Send the converted outcome through Review Queue before treating it as accepted truth.",
    ],
  };
};

export const summarizeBrainstorm = (session: BrainstormSession) => {
  const selected = session.ideas.filter((idea) => session.selectedIdeaIds.includes(idea.id));
  const converted = session.outcomes.filter((outcome) => outcome.conversionStatus === "converted").length;
  const avgScore = session.ideas.length
    ? Math.round(session.ideas.reduce((total, idea) => total + idea.score, 0) / session.ideas.length)
    : 0;
  return {
    selectedCount: selected.length,
    ideaCount: session.ideas.length,
    convertedCount: converted,
    averageScore: avgScore,
    topIdea: [...session.ideas].sort((a, b) => b.score - a.score)[0],
  };
};

export const createBrainstormMarkdown = (session: BrainstormSession) => {
  const selected = session.ideas.filter((idea) => session.selectedIdeaIds.includes(idea.id));
  return `# Brainstorm: ${session.title}\n\n` +
    `Scope: ${session.scope}\nMode: ${session.mode}\nStatus: ${session.status}\nContext: ${session.contextSummary}\n\n` +
    `## Prompt\n${session.prompt}\n\n` +
    `## Selected ideas\n${selected.map((idea) => `- **${idea.title}** (${idea.score}/100): ${idea.description}`).join("\n") || "- No selected ideas yet."}\n\n` +
    `## Clusters\n${session.clusters.map((cluster) => `### ${cluster.title}\n${cluster.summary}\n\nRecommended action: ${cluster.recommendedAction}`).join("\n\n")}\n\n` +
    `## Outcomes\n${session.outcomes.map((outcome) => `- **${outcome.title}** — ${outcome.summary}`).join("\n")}\n\n` +
    `## Next actions\n${session.nextActions.map((action) => `- ${action}`).join("\n")}\n`;
};

export const createFeatureFromBrainstorm = (project: Project, session: BrainstormSession): Feature => {
  const summary = summarizeBrainstorm(session);
  const topIdea = summary.topIdea;
  const featureId = `f-brainstorm-${slugify(session.title)}`;
  return {
    id: featureId,
    name: session.title,
    description: topIdea?.description ?? session.prompt,
    status: "Todo",
    lifecycle: "feature_candidate",
    intent: `Converted from brainstorm ${session.id}. Review before implementation.`,
    evidenceStrength: "medium",
    confidence: summary.averageScore,
    health: 72,
    bugs: [],
    tasks: [
      {
        id: `T-${featureId}-01`,
        title: "Review brainstorm outcome and define acceptance criteria",
        priority: "High",
        status: "Todo",
        dueDate: "Next planning pass",
        feature: session.title,
      },
      {
        id: `T-${featureId}-02`,
        title: "Create first implementation slice from selected ideas",
        priority: "Medium",
        status: "Todo",
        dueDate: "After review approval",
        feature: session.title,
      },
    ],
    decisions: [
      {
        id: `D-${featureId}-candidate`,
        title: `Brainstorm conversion candidate: ${session.title}`,
        author: "ProjectBrain Brainstorm CPU",
        date: nowIso(),
        status: "Proposed",
        context: session.prompt,
        rationale: topIdea?.rationale,
        confidence: summary.averageScore,
        source: session.id,
        feature: session.title,
      },
    ],
    codeEvidence: [],
    aiSuggestions: [],
    trust: {
      source: `Brainstorm CPU session ${session.id}`,
      confidence: summary.averageScore,
      evidence: [],
      lastChecked: nowIso(),
      approvalState: "pending",
    },
  };
};

export const addBrainstormFeatureToProject = (project: Project, session: BrainstormSession): Project => {
  const feature = createFeatureFromBrainstorm(project, session);
  const groupId = "fg-brainstorm-lab";
  const existingGroup = project.featureGroups.find((group) => group.id === groupId);
  const updatedGroups: FeatureGroup[] = existingGroup
    ? project.featureGroups.map((group) =>
        group.id === groupId
          ? { ...group, features: group.features.some((item) => item.id === feature.id) ? group.features : [feature, ...group.features] }
          : group,
      )
    : [
        {
          id: groupId,
          name: "Brainstorm Lab",
          description: "Ideas converted from Brainstorm CPU sessions before full implementation.",
          focusArea: "execution",
          features: [feature],
        },
        ...project.featureGroups,
      ];

  const updatedBrainstorms = (project.brainstorms ?? []).map((item) =>
    item.id === session.id
      ? {
          ...item,
          status: "converted" as const,
          updatedAt: nowIso(),
          outcomes: item.outcomes.map((outcome) =>
            outcome.type === "feature_candidate"
              ? { ...outcome, conversionStatus: "converted" as const, targetRoute: `/projects/${project.id}/features/${feature.id}` }
              : outcome,
          ),
        }
      : item,
  );

  return {
    ...project,
    health: Math.min(100, project.health + 2),
    featureGroups: updatedGroups,
    brainstorms: updatedBrainstorms,
    starterReviewItems: [
      ...((project.starterReviewItems ?? []).filter((item) => item.id !== `rq-${session.id}-feature`)),
      {
        id: `rq-${session.id}-feature`,
        projectId: project.id,
        type: "feature candidate",
        title: `Review converted brainstorm feature: ${session.title}`,
        description: `A brainstorm session was converted into a feature candidate. Review before treating it as accepted scope.`,
        priority: "important",
        source: "Brainstorm CPU",
        confidence: summarizeBrainstorm(session).averageScore,
        evidenceStrength: "medium",
        verificationState: "needs evidence",
        suggestedAction: "Approve, edit, or reject the converted feature candidate.",
        availableActions: ["accept", "edit", "reject"],
        attribution: { createdBy: "chatgpt", approvalState: "pending" },
        createdAt: nowIso(),
      },
    ],
    starterOperatingLog: [
      ...(project.starterOperatingLog ?? []),
      {
        id: `log-${session.id}-converted`,
        projectId: project.id,
        timestamp: nowIso(),
        type: "project update",
        title: "Brainstorm converted to feature candidate",
        summary: `${session.title} was converted into ${feature.name} and queued for review.`,
        linkedEntityIds: [feature.id, session.id],
        source: "Brainstorm CPU",
      },
    ],
  };
};


const selectedBrainstormIdeas = (session: BrainstormSession): BrainstormIdea[] =>
  session.ideas.filter((idea) => session.selectedIdeaIds.includes(idea.id));

const markOutcomeConverted = (session: BrainstormSession, types: BrainstormOutcome["type"][], targetRoute: string): BrainstormSession => ({
  ...session,
  status: "converted",
  updatedAt: nowIso(),
  outcomes: session.outcomes.map((outcome) =>
    types.includes(outcome.type)
      ? { ...outcome, conversionStatus: "converted", targetRoute }
      : outcome,
  ),
});

export const createProjectDraftFromBrainstorm = (session: BrainstormSession) => {
  const selected = selectedBrainstormIdeas(session);
  return `# Project candidate from brainstorm: ${session.title}\n\n` +
    `Source brainstorm: ${session.id}\nScope: ${session.scope}\nMode: ${session.mode}\n\n` +
    `## Project idea\n${session.prompt}\n\n` +
    `## Strongest selected ideas\n${selected.map((idea) => `- **${idea.title}** (${idea.score}/100): ${idea.description}`).join("\n") || "- No selected ideas yet."}\n\n` +
    `## Suggested first slice\n${selected[0]?.nextStep ?? "Define the smallest useful vertical slice and review it before implementation."}\n\n` +
    `## Review rule\nThis is only a project candidate. It should go through first-run intake, review and accepted truth before implementation.\n`;
};

export const addBrainstormDocumentationToProject = (project: Project, session: BrainstormSession): Project => {
  const now = nowIso();
  const docId = `doc-brainstorm-${slugify(session.title)}`;
  const reviewId = `rq-${session.id}-documentation`;
  const updatedSession = markOutcomeConverted(session, ["documentation_candidate"], `/projects/${project.id}/documentation`);
  const doc = {
    id: docId,
    projectId: project.id,
    title: `Brainstorm documentation seed: ${session.title}`,
    kind: "feature specs" as const,
    status: "generated pending approval" as const,
    linkedFeatureIds: [],
    lastUpdated: now,
    approvalState: "pending" as const,
    primaryContextPackId: project.activeContextPackId,
    selectedContextPackIds: project.activeContextPackId ? [project.activeContextPackId] : [],
    contextSelectionSummary: `Generated from Brainstorm CPU session ${session.id}.`,
  };
  return {
    ...project,
    brainstorms: (project.brainstorms ?? []).map((item) => item.id === session.id ? updatedSession : item),
    starterDocumentationItems: [
      doc,
      ...((project.starterDocumentationItems ?? []).filter((item) => item.id !== docId)),
    ],
    starterReviewItems: [
      ...((project.starterReviewItems ?? []).filter((item) => item.id !== reviewId)),
      {
        id: reviewId,
        projectId: project.id,
        type: "documentation update",
        title: `Review brainstorm documentation seed: ${session.title}`,
        description: "A brainstorm outcome was converted into a documentation seed. Review before treating it as project documentation.",
        priority: "normal",
        source: "Brainstorm CPU",
        confidence: summarizeBrainstorm(session).averageScore,
        evidenceStrength: "medium",
        verificationState: "needs evidence",
        suggestedAction: "Approve, edit, or reject the documentation seed.",
        availableActions: ["accept", "edit", "reject"],
        attribution: { createdBy: "chatgpt", approvalState: "pending" },
        createdAt: now,
      },
    ],
    starterOperatingLog: [
      ...(project.starterOperatingLog ?? []),
      {
        id: `log-${session.id}-documentation`,
        projectId: project.id,
        timestamp: now,
        type: "project update",
        title: "Brainstorm converted to documentation seed",
        summary: `${session.title} was converted into a review-gated documentation seed.`,
        linkedEntityIds: [session.id, docId, reviewId],
        source: "Brainstorm CPU",
      },
    ],
  };
};

export const addBrainstormContextPackToProject = (project: Project, session: BrainstormSession): Project => {
  const now = nowIso();
  const packId = `ctx-brainstorm-${slugify(session.title)}`;
  const selected = selectedBrainstormIdeas(session);
  const updatedSession = markOutcomeConverted(session, ["context_pack_seed"], `/projects/${project.id}/context-packs`);
  const pack = {
    id: packId,
    projectId: project.id,
    title: `Brainstorm context: ${session.title}`,
    category: "memory" as const,
    dna: project.dna,
    summary: `Reusable context distilled from brainstorm ${session.id}: ${session.prompt}`,
    assumptions: selected.map((idea) => idea.rationale),
    constraints: project.constraints?.map((constraint) => constraint.description) ?? [],
    evidence: [],
    signals: selected.map((idea) => `${idea.angle}: ${idea.title}`),
    risks: session.ideas.filter((idea) => idea.angle === "risk").map((idea) => idea.description),
    quality: {
      dnaIncluded: true,
      constitutionIncluded: Boolean(project.constitution),
      constraintsIncluded: Boolean(project.constraints?.length),
      featuresIncluded: false,
      evidenceIncluded: false,
      risksIncluded: session.ideas.some((idea) => idea.angle === "risk"),
      memoryIncluded: true,
      doNotBreakIncluded: Boolean(project.constraints?.length),
      verificationIncluded: false,
      score: Math.min(92, 62 + selected.length * 8),
    },
    trust: {
      source: `Brainstorm CPU session ${session.id}`,
      confidence: summarizeBrainstorm(session).averageScore,
      evidence: [],
      lastChecked: now,
      approvalState: "pending" as const,
    },
    generatedBy: "manual" as const,
    createdAt: now,
    updatedAt: now,
  };
  return {
    ...project,
    activeContextPackId: project.activeContextPackId ?? packId,
    brainstorms: (project.brainstorms ?? []).map((item) => item.id === session.id ? updatedSession : item),
    starterContextPacks: [pack, ...((project.starterContextPacks ?? []).filter((item) => item.id !== packId))],
    starterOperatingLog: [
      ...(project.starterOperatingLog ?? []),
      {
        id: `log-${session.id}-context`,
        projectId: project.id,
        timestamp: now,
        type: "project update",
        title: "Brainstorm converted to context pack seed",
        summary: `${session.title} was packaged as reusable brainstorm context.`,
        linkedEntityIds: [session.id, packId],
        source: "Brainstorm CPU",
      },
    ],
  };
};

export const addBrainstormBlueprintSeedToProject = (project: Project, session: BrainstormSession): Project => {
  const now = nowIso();
  const reviewId = `rq-${session.id}-blueprint-node`;
  const updatedSession = markOutcomeConverted(session, ["implementation_slice", "documentation_candidate"], `/projects/${project.id}/blueprint?brainstormId=${session.id}`);
  return {
    ...project,
    brainstorms: (project.brainstorms ?? []).map((item) => item.id === session.id ? updatedSession : item),
    starterReviewItems: [
      ...((project.starterReviewItems ?? []).filter((item) => item.id !== reviewId)),
      {
        id: reviewId,
        projectId: project.id,
        type: "documentation update",
        title: `Review blueprint node candidate: ${session.title}`,
        description: "A brainstorm outcome should become or refresh a Blueprint Engine document node.",
        priority: "important",
        source: "Brainstorm CPU",
        confidence: summarizeBrainstorm(session).averageScore,
        evidenceStrength: "medium",
        verificationState: "needs evidence",
        suggestedAction: "Create or update a blueprint node from this brainstorm before exporting docs.",
        availableActions: ["accept", "edit", "reject", "convert"],
        attribution: { createdBy: "chatgpt", approvalState: "pending" },
        createdAt: now,
      },
    ],
    starterOperatingLog: [
      ...(project.starterOperatingLog ?? []),
      {
        id: `log-${session.id}-blueprint`,
        projectId: project.id,
        timestamp: now,
        type: "project update",
        title: "Brainstorm queued as blueprint node candidate",
        summary: `${session.title} was queued for Blueprint Engine review as a documentation node candidate.`,
        linkedEntityIds: [session.id, reviewId],
        source: "Brainstorm CPU",
      },
    ],
  };
};

export const createBrainstormRoadmapMarkdown = (session: BrainstormSession) => {
  const selected = selectedBrainstormIdeas(session);
  const clusters = session.clusters.map((cluster, index) => `${index + 1}. ${cluster.title} — ${cluster.recommendedAction}`).join("\n");
  return `# Brainstorm roadmap: ${session.title}\n\n` +
    `Source brainstorm: ${session.id}\nScope: ${session.scope}\nMode: ${session.mode}\n\n` +
    `## Recommended initiative\n${session.title}\n\n` +
    `## Selected signals\n${selected.map((idea) => `- **${idea.title}** (${idea.impact} impact, ${idea.effort} effort): ${idea.nextStep}`).join("\n") || "- No selected ideas yet."}\n\n` +
    `## Roadmap lanes\n${clusters || "No clusters available."}\n\n` +
    `## First implementation slice\n${selected[0]?.nextStep ?? "Review the selected ideas and define the smallest useful implementation slice."}\n\n` +
    `## Review rule\nThis roadmap initiative is a candidate. It should be reviewed before becoming committed delivery scope.\n`;
};

export const createBrainstormIdeaGraphSummary = (session: BrainstormSession) => {
  const selected = new Set(session.selectedIdeaIds);
  const selectedIdeas = session.ideas.filter((idea) => selected.has(idea.id));
  const selectedAngles = Array.from(new Set(selectedIdeas.map((idea) => idea.angle)));
  const clusterCoverage = session.clusters.map((cluster) => ({
    clusterId: cluster.id,
    title: cluster.title,
    ideaCount: cluster.ideaIds.length,
    selectedCount: cluster.ideaIds.filter((id) => selected.has(id)).length,
    recommendedAction: cluster.recommendedAction,
  }));
  const outcomeCoverage = session.outcomes.map((outcome) => ({
    outcomeId: outcome.id,
    title: outcome.title,
    type: outcome.type,
    selectedSignals: outcome.sourceIdeaIds.filter((id) => selected.has(id)).length,
    conversionStatus: outcome.conversionStatus,
  }));
  return {
    selectedAngles,
    clusterCoverage,
    outcomeCoverage,
    strongestCluster: [...clusterCoverage].sort((a, b) => b.selectedCount - a.selectedCount)[0],
    convertedOutcomes: outcomeCoverage.filter((outcome) => outcome.conversionStatus === "converted"),
  };
};

export const addBrainstormInitiativeToProject = (project: Project, session: BrainstormSession): Project => {
  const now = nowIso();
  const initiativeId = `init-brainstorm-${slugify(session.title)}`;
  const reviewId = `rq-${session.id}-initiative`;
  const selected = selectedBrainstormIdeas(session);
  const updatedSession = markOutcomeConverted(session, ["initiative_candidate", "implementation_slice"], `/projects/${project.id}/initiatives`);
  const initiative = {
    id: initiativeId,
    projectId: project.id,
    title: `Brainstorm initiative: ${session.title}`,
    intent: `${session.prompt}\n\nSelected ideas: ${selected.map((idea) => idea.title).join(", ") || "No selected ideas yet."}`,
    status: "proposed" as const,
    featureIds: [],
    priority: selected.some((idea) => idea.impact === "high") ? "important" as const : "normal" as const,
  };
  return {
    ...project,
    initiatives: [initiative, ...((project.initiatives ?? []).filter((item) => item.id !== initiativeId))],
    brainstorms: (project.brainstorms ?? []).map((item) => item.id === session.id ? updatedSession : item),
    starterReviewItems: [
      ...((project.starterReviewItems ?? []).filter((item) => item.id !== reviewId)),
      {
        id: reviewId,
        projectId: project.id,
        type: "initiative",
        title: `Review brainstorm initiative: ${session.title}`,
        description: "A brainstorm outcome was merged into a roadmap-level initiative. Review before treating it as planned delivery scope.",
        priority: "important",
        source: "Brainstorm CPU",
        confidence: summarizeBrainstorm(session).averageScore,
        evidenceStrength: "medium",
        verificationState: "needs evidence",
        suggestedAction: "Approve, edit, or reject the roadmap initiative candidate.",
        availableActions: ["accept", "edit", "reject"],
        attribution: { createdBy: "chatgpt", approvalState: "pending" },
        createdAt: now,
      },
    ],
    starterOperatingLog: [
      ...(project.starterOperatingLog ?? []),
      {
        id: `log-${session.id}-initiative`,
        projectId: project.id,
        timestamp: now,
        type: "project update",
        title: "Brainstorm merged into roadmap initiative",
        summary: `${session.title} was merged into a proposed roadmap initiative and queued for review.`,
        linkedEntityIds: [session.id, initiativeId, reviewId],
        source: "Brainstorm CPU",
      },
    ],
  };
};
