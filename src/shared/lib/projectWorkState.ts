import { deliveryWorkRank } from "@projectbrain/contracts";
import type { AutoModeState } from "@/shared/api/autonomyApi";
import type { WorkGraphSnapshot } from "@/shared/api/operatingSystemTypes";
import type { FeatureDelivery } from "@/shared/lib/featureDeliveryModel";
import { getAutoModeOperationalState } from "@/shared/lib/autoModePresentation";
import { canonicalLifecycleCopy, canonicalLifecycleForAutonomy, type CanonicalLifecycle } from "@/shared/lib/canonicalLifecycle";
import { summarizeHumanBlocker, summarizeTechnicalBlocker } from "@/shared/lib/operationalCopy";
import { projectRoutePath } from "@/shared/lib/routeRegistry";
import { getDeliveryUserPresentation } from "@/shared/lib/userExperience";

export type ProjectWorkKind = "needs_user" | "blocked" | "working" | "waiting_external" | "retrying" | "queued" | "ready";

export type ProjectWorkDiagnosisKind =
  | "human_decision"
  | "active_lease"
  | "ci_waiting"
  | "retry_cooldown"
  | "executor_offline"
  | "dependency_waiting"
  | "policy_boundary"
  | "roadmap_complete"
  | "no_runnable_work"
  | "stale_job"
  | "capacity_exhausted"
  | "failed_work";

export type ProjectWorkDiagnosis = {
  kind: ProjectWorkDiagnosisKind;
  title: string;
  detail: string;
  severity: "info" | "warning" | "critical";
  actionLabel?: string;
  actionRoute?: string;
};

export type ProjectWorkBlocker = {
  kind: "human" | "retryable" | "dependency" | "failed";
  reason: string;
  retryAt?: string;
};

export type ProjectWorkExecutor = {
  status: "working" | "waiting" | "offline" | "unknown";
  actor?: string;
  runId?: string;
};

export type ProjectWorkState = {
  /** Compatibility presentation state. Use lifecycle for cross-surface decisions. */
  kind: ProjectWorkKind;
  lifecycle: CanonicalLifecycle;
  label: string;
  headline: string;
  detail: string;
  primaryLabel: string;
  primaryRoute: string;
  progress?: number;
  currentDelivery?: FeatureDelivery;
  recentResult?: FeatureDelivery;
  currentPhase?: { id: string; title: string; objective: string; status: string };
  currentItem?: { id: string; title: string; status: string };
  nextExpectedAction?: string;
  executor?: ProjectWorkExecutor;
  startedAt?: string;
  lastMeaningfulProgress?: string;
  blocker?: ProjectWorkBlocker;
  completedWorkCount: number;
  totalCommittedWorkCount: number;
  latestMeaningfulResult?: FeatureDelivery;
  diagnosis: ProjectWorkDiagnosis;
  userActionRequired: boolean;
  autoOpenItems: number;
  autoEnabled: boolean;
  autoHumanBlocker: boolean;
  autoRetrying: boolean;
  autoWorking: boolean;
};

export type ProjectWorkStateOptions = {
  /** Live reviews and initiative blockers are folded into the same authority. */
  attentionRequired?: boolean;
  attentionCount?: number;
  attentionDetail?: string;
  /** Durable cross-domain work is authoritative when roadmap-only state is idle. */
  workGraph?: WorkGraphSnapshot;
  completionStatus?: "incomplete" | "complete";
};

const dateValue = (value: string | undefined) => {
  const parsed = value ? Date.parse(value) : Number.NaN;
  return Number.isFinite(parsed) ? parsed : 0;
};

export const selectCurrentDelivery = (deliveries: FeatureDelivery[]) => deliveries
  .filter((delivery) => deliveryWorkRank[delivery.spec.status] > 0)
  .sort((left, right) => {
    const leftNeedsUser = left.spec.status === "awaiting_approval" && left.approvalState === "pending" ? 1 : 0;
    const rightNeedsUser = right.spec.status === "awaiting_approval" && right.approvalState === "pending" ? 1 : 0;
    if (leftNeedsUser !== rightNeedsUser) return rightNeedsUser - leftNeedsUser;
    const rank = deliveryWorkRank[right.spec.status] - deliveryWorkRank[left.spec.status];
    if (rank) return rank;
    return dateValue(right.updatedAt || right.spec.updatedAt) - dateValue(left.updatedAt || left.spec.updatedAt);
  })[0];

export const selectRecentResult = (deliveries: FeatureDelivery[]) => deliveries
  .filter((delivery) => delivery.spec.status === "verified" || delivery.spec.status === "released")
  .sort((left, right) => dateValue(right.updatedAt || right.spec.updatedAt) - dateValue(left.updatedAt || left.spec.updatedAt))[0];

const diagnosis = (
  kind: ProjectWorkDiagnosisKind,
  title: string,
  detail: string,
  severity: ProjectWorkDiagnosis["severity"],
  actionLabel?: string,
  actionRoute?: string,
): ProjectWorkDiagnosis => ({ kind, title, detail, severity, ...(actionLabel ? { actionLabel } : {}), ...(actionRoute ? { actionRoute } : {}) });

const currentRoadmapContext = (state: AutoModeState) => {
  const roadmap = state.roadmap;
  const phase = roadmap?.phases[roadmap.currentPhaseIndex]
    ?? roadmap?.phases.find((candidate) => candidate.status !== "completed");
  const executionItems = phase?.items.filter((candidate) => candidate.scope !== "future" && candidate.scope !== "stretch") ?? [];
  const item = state.activeLease?.itemId
    ? executionItems.find((candidate) => candidate.id === state.activeLease?.itemId)
    : executionItems.find((candidate) => candidate.status !== "completed");
  return {
    phase: phase ? { id: phase.id, title: phase.title, objective: phase.objective, status: phase.status } : undefined,
    item: item ? { id: item.id, title: item.title, status: item.status } : undefined,
  };
};

const progressFor = (state: AutoModeState | undefined, currentDelivery?: FeatureDelivery) => {
  if (currentDelivery) return getDeliveryUserPresentation(currentDelivery).progress;
  if (!state) return undefined;
  const items = state.roadmap?.phases.flatMap((phase) => phase.items)
    .filter((item) => item.scope !== "future" && item.scope !== "stretch") ?? [];
  if (!items.length) return undefined;
  return Math.round((items.filter((item) => item.status === "completed").length / items.length) * 100);
};

const latestProgress = (state: AutoModeState | undefined, currentDelivery?: FeatureDelivery, recentResult?: FeatureDelivery) => {
  const timestamps = [
    currentDelivery?.updatedAt,
    currentDelivery?.spec.updatedAt,
    recentResult?.updatedAt,
    state?.updatedAt,
    state?.activeLease?.createdAt,
    ...(state?.events.slice(-5).map((entry) => entry.at) ?? []),
  ].map(dateValue).filter((value) => value > 0);
  return timestamps.length ? new Date(Math.max(...timestamps)).toISOString() : undefined;
};

export const resolveProjectWorkState = (
  projectId: string,
  deliveries: FeatureDelivery[],
  autoState?: AutoModeState,
  options: ProjectWorkStateOptions = {},
): ProjectWorkState => {
  const currentDelivery = selectCurrentDelivery(deliveries);
  const recentResult = selectRecentResult(deliveries);
  const deliveryPresentation = currentDelivery ? getDeliveryUserPresentation(currentDelivery) : undefined;
  const autoPresentation = autoState ? getAutoModeOperationalState(autoState) : undefined;
  const roadmapItems = autoState?.roadmap?.phases.flatMap((phase) => phase.items) ?? [];
  const executionItems = roadmapItems.filter((item) => item.scope !== "future" && item.scope !== "stretch");
  const autoOpenItems = executionItems.filter((item) => item.status !== "completed").length;
  const completedWorkCount = executionItems.filter((item) => item.status === "completed").length;
  const totalCommittedWorkCount = executionItems.length;
  const autoHumanBlocker = autoState?.blocker?.kind === "human";
  const autoRetrying = Boolean(autoState?.enabled && autoState?.blocker?.kind === "retryable");
  const autoWorking = Boolean(autoState?.enabled && autoState?.activeLease && dateValue(autoState.activeLease.expiresAt) > Date.now());
  const autoEnabled = Boolean(autoState?.enabled);
  const autoLifecycle = autoState ? canonicalLifecycleForAutonomy(autoState) : undefined;
  const roadmapContext = autoState ? currentRoadmapContext(autoState) : { phase: undefined, item: undefined };
  const executor: ProjectWorkExecutor | undefined = autoWorking
    ? { status: "working", ...(autoState?.activeLease?.actor ? { actor: autoState.activeLease.actor } : {}), ...(autoState?.activeLease?.runId ? { runId: autoState.activeLease.runId } : {}) }
    : autoEnabled && autoOpenItems > 0
      ? { status: "waiting" }
      : currentDelivery
        ? { status: deliveryPresentation?.lifecycle === "running" ? "working" : "waiting" }
        : undefined;
  const blocker: ProjectWorkBlocker | undefined = autoState?.blocker
    ? { kind: autoState.blocker.kind, reason: autoState.blocker.reason, ...(autoState.blocker.retryAt ? { retryAt: autoState.blocker.retryAt } : {}) }
    : deliveryPresentation?.state === "blocked"
      ? { kind: "failed", reason: deliveryPresentation.description }
      : undefined;
  const baseRoute = (key: "overview" | "workspace" | "attention" | "results" | "activity") => projectRoutePath(projectId, key);
  const common = {
    currentDelivery,
    recentResult,
    currentPhase: roadmapContext.phase,
    currentItem: roadmapContext.item,
    executor,
    ...(currentDelivery?.createdAt || recentResult?.createdAt || autoState?.activeLease?.createdAt ? { startedAt: currentDelivery?.createdAt ?? recentResult?.createdAt ?? autoState?.activeLease?.createdAt } : {}),
    ...(latestProgress(autoState, currentDelivery, recentResult) ? { lastMeaningfulProgress: latestProgress(autoState, currentDelivery, recentResult) } : {}),
    ...(blocker ? { blocker } : {}),
    completedWorkCount,
    totalCommittedWorkCount,
    ...(recentResult ? { latestMeaningfulResult: recentResult } : {}),
    autoOpenItems,
    autoEnabled,
    autoHumanBlocker,
    autoRetrying,
    autoWorking,
  };
  const attentionCount = options.attentionCount ?? 0;
  const attentionAction = baseRoute("attention");

  if (autoHumanBlocker || options.attentionRequired) {
    const detail = autoHumanBlocker
      ? summarizeHumanBlocker(autoState?.blocker?.reason)
      : options.attentionDetail ?? `${attentionCount || "Er zijn"} menselijke aandachtspunten wachten op afhandeling.`;
    return {
      ...common,
      kind: "needs_user",
      lifecycle: "needs_user",
      label: canonicalLifecycleCopy.needs_user.label,
      headline: autoHumanBlocker ? "ProjectBrain heeft jouw beslissing of toegang nodig." : "ProjectBrain wacht op jouw aandacht.",
      detail,
      primaryLabel: "Jouw aandacht bekijken",
      primaryRoute: attentionAction,
      progress: progressFor(autoState, currentDelivery),
      diagnosis: diagnosis("human_decision", "Er is een beslissing nodig", detail, "warning", "Jouw aandacht bekijken", attentionAction),
      userActionRequired: true,
    };
  }

  if (deliveryPresentation?.state === "needs_user") {
    const detail = deliveryPresentation.description;
    return {
      ...common,
      kind: "needs_user",
      lifecycle: deliveryPresentation.lifecycle,
      label: deliveryPresentation.label,
      headline: deliveryPresentation.headline,
      detail,
      primaryLabel: "Beslissing bekijken",
      primaryRoute: attentionAction,
      progress: deliveryPresentation.progress,
      diagnosis: diagnosis("human_decision", "Er is een beslissing nodig", detail, "warning", "Beslissing bekijken", attentionAction),
      userActionRequired: true,
    };
  }

  // "Geblokkeerd" means that nothing recovers by itself: live execution and planned recovery outrank an old failure.
  if (deliveryPresentation?.state === "blocked" && !autoWorking && !autoRetrying) {
    const detail = deliveryPresentation.description;
    return {
      ...common,
      kind: "blocked",
      lifecycle: "failed",
      label: deliveryPresentation.label,
      headline: deliveryPresentation.headline,
      detail,
      primaryLabel: "Opdracht bekijken",
      primaryRoute: `/projects/${encodeURIComponent(projectId)}/initiatives/${encodeURIComponent(currentDelivery!.id)}`,
      progress: deliveryPresentation.progress,
      diagnosis: diagnosis("failed_work", "Deze opdracht kan niet verder", detail, "critical", "Opdracht bekijken", `/projects/${encodeURIComponent(projectId)}/initiatives/${encodeURIComponent(currentDelivery!.id)}`),
      userActionRequired: false,
    };
  }

  // Confirmed execution outranks a plan that only waits.
  if (deliveryPresentation?.state === "waiting_external" && !autoWorking) {
    const detail = deliveryPresentation.description;
    const route = `/projects/${encodeURIComponent(projectId)}/initiatives/${encodeURIComponent(currentDelivery!.id)}`;
    return {
      ...common,
      kind: "waiting_external",
      lifecycle: "waiting",
      label: deliveryPresentation.label,
      headline: deliveryPresentation.headline,
      detail,
      primaryLabel: "Opdracht volgen",
      primaryRoute: route,
      progress: deliveryPresentation.progress,
      diagnosis: diagnosis("ci_waiting", "Een externe controle loopt", detail, "info", "Opdracht volgen", route),
      userActionRequired: false,
    };
  }

  if (deliveryPresentation?.state === "working" && (deliveryPresentation.lifecycle === "running" || !autoWorking)) {
    const lifecycle = deliveryPresentation.lifecycle;
    const detail = deliveryPresentation.description;
    const route = `/projects/${encodeURIComponent(projectId)}/initiatives/${encodeURIComponent(currentDelivery!.id)}`;
    return {
      ...common,
      kind: "working",
      lifecycle,
      label: deliveryPresentation.label,
      headline: deliveryPresentation.headline,
      detail,
      primaryLabel: "Opdracht volgen",
      primaryRoute: route,
      progress: deliveryPresentation.progress,
      diagnosis: diagnosis("active_lease", "De huidige opdracht heeft een volgende stap", detail, "info", "Opdracht volgen", route),
      userActionRequired: false,
    };
  }

  if (autoWorking) {
    const route = `/projects/${encodeURIComponent(projectId)}/auto`;
    const currentWork = roadmapContext.item?.title ?? roadmapContext.phase?.title;
    const detail = autoPresentation?.detail ?? "Een uitvoerder bezit momenteel een geldige werklease.";
    return {
      ...common,
      kind: "working",
      lifecycle: "running",
      label: autoPresentation?.label ?? canonicalLifecycleCopy.running.label,
      headline: autoPresentation?.headline ?? "ProjectBrain werkt autonoom verder.",
      detail,
      primaryLabel: "Opdrachten openen",
      primaryRoute: route,
      progress: progressFor(autoState, currentDelivery),
      nextExpectedAction: currentWork ? `Volgende stap: ${currentWork}.` : "De uitvoerder rapporteert de volgende stap zodra deze klaar is.",
      diagnosis: diagnosis("active_lease", currentWork ? `ProjectBrain werkt aan ${currentWork}` : "ProjectBrain werkt actief", detail, "info", "Opdrachten openen", route),
      userActionRequired: false,
    };
  }

  if (autoRetrying) {
    const route = baseRoute("overview");
    const detail = autoPresentation?.detail ?? "De fout blijft buiten Jouw aandacht en wordt na cooldown opnieuw geprobeerd.";
    return {
      ...common,
      kind: "retrying",
      lifecycle: "recovering",
      label: autoPresentation?.label ?? canonicalLifecycleCopy.recovering.label,
      headline: autoPresentation?.headline ?? "ProjectBrain herstelt een technisch probleem automatisch.",
      detail,
      primaryLabel: "Voortgang bekijken",
      primaryRoute: route,
      nextExpectedAction: autoState?.blocker?.retryAt ? `Nieuwe poging vanaf ${new Date(autoState.blocker.retryAt).toLocaleString("nl-BE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}.` : "ProjectBrain probeert de opdracht opnieuw zodra de cooldown voorbij is.",
      diagnosis: diagnosis("retry_cooldown", "Automatisch herstel is gepland", detail, "warning", "Voortgang bekijken", route),
      userActionRequired: false,
    };
  }

  const externalWaiting = executionItems.some((item) => item.status !== "completed" && item.waitingExternal);
  if (externalWaiting && !options.workGraph) {
    const detail = "ProjectBrain wacht op een externe afhankelijkheid. Zodra die reageert, wordt de opdracht opnieuw planbaar.";
    return {
      ...common,
      kind: "waiting_external",
      lifecycle: "waiting",
      label: canonicalLifecycleCopy.waiting.label,
      headline: "Een externe afhankelijkheid moet eerst reageren.",
      detail,
      primaryLabel: "Voortgang bekijken",
      primaryRoute: baseRoute("overview"),
      progress: progressFor(autoState, currentDelivery),
      diagnosis: diagnosis("ci_waiting", "ProjectBrain wacht op een extern systeem", detail, "info", "Voortgang bekijken", baseRoute("overview")),
      userActionRequired: false,
    };
  }

  if (autoLifecycle === "failed" && !options.workGraph) {
    const route = `/projects/${encodeURIComponent(projectId)}/auto`;
    const detail = autoPresentation?.detail ?? "De autonome roadmap kan momenteel niet verantwoord verder.";
    return {
      ...common,
      kind: "blocked",
      lifecycle: "failed",
      label: canonicalLifecycleCopy.failed.label,
      headline: "De autonome uitvoering kan niet verder.",
      detail,
      primaryLabel: "Blokkade bekijken",
      primaryRoute: route,
      progress: progressFor(autoState, currentDelivery),
      diagnosis: diagnosis("failed_work", "De uitvoeringsroute is gestopt", detail, "critical", "Blokkade bekijken", route),
      userActionRequired: false,
    };
  }

  if (autoOpenItems > 0 && !options.workGraph) {
    const route = `/projects/${encodeURIComponent(projectId)}/auto`;
    const hasBlockedItem = executionItems.some((item) => item.status === "blocked");
    const hasStaleItem = executionItems.some((item) => item.status === "in_progress");
    const isPaused = !autoEnabled;
    const kind: ProjectWorkDiagnosisKind = isPaused
      ? "policy_boundary"
      : hasBlockedItem
        ? "dependency_waiting"
        : hasStaleItem
          ? "stale_job"
          : "executor_offline";
    const queueDetail = isPaused
      ? "Je opdrachten blijven bewaard. Open de wachtrij en schakel Auto in wanneer je de uitvoering wilt hervatten."
      : hasBlockedItem
        ? "Een werkitem wacht op een afhankelijkheid voordat de volgende veilige stap beschikbaar is."
        : hasStaleItem
          ? "Een werkitem staat als bezig geregistreerd, maar er is nu geen actieve uitvoerder bevestigd."
          : "De opdrachten zijn duurzaam opgeslagen. Een volgende beschikbare uitvoerder-run kan ze claimen; er is nu geen actieve uitvoerder bevestigd.";
    const diagnosisTitle = isPaused
      ? "Auto Mode staat uit"
      : hasBlockedItem
        ? "Een afhankelijkheid houdt de wachtrij tegen"
        : hasStaleItem
          ? "Een werkitem heeft geen actieve uitvoerder"
          : "Er is nog geen actieve uitvoerder";
    return {
      ...common,
      kind: "queued",
      lifecycle: "ready",
      label: isPaused ? "Gepauzeerd" : "In wachtrij",
      headline: isPaused ? `${autoOpenItems} ${autoOpenItems === 1 ? "werkitem wacht" : "werkitems wachten"} tot je Auto aanzet.` : `${autoOpenItems} ${autoOpenItems === 1 ? "werkitem staat" : "werkitems staan"} klaar voor uitvoering.`,
      detail: queueDetail,
      primaryLabel: "Wachtrij openen",
      primaryRoute: route,
      progress: progressFor(autoState, currentDelivery),
      nextExpectedAction: isPaused ? "Zet Auto Mode aan om de wachtrij te starten." : "De volgende uitvoerder pakt het eerstvolgende veilige werkitem op.",
      diagnosis: diagnosis(kind, diagnosisTitle, queueDetail, isPaused || hasBlockedItem ? "warning" : "info", "Wachtrij openen", route),
      userActionRequired: false,
    };
  }

  const graph = options.workGraph;
  if (graph?.counts.needsUser) {
    const blockingNode = graph.blockers.find((node) => node.executionEligibility === "needs_user");
    const detail = summarizeHumanBlocker(blockingNode?.blockReason);
    return {
      ...common,
      kind: "needs_user",
      lifecycle: "needs_user",
      label: canonicalLifecycleCopy.needs_user.label,
      headline: "ProjectBrain heeft jouw beslissing nodig.",
      detail,
      primaryLabel: "Jouw aandacht bekijken",
      primaryRoute: attentionAction,
      nextExpectedAction: "Na jouw beslissing kan ProjectBrain de veilige volgende stap opnieuw kiezen.",
      diagnosis: diagnosis("human_decision", "Er is een beslissing nodig", detail, "warning", "Jouw aandacht bekijken", attentionAction),
      userActionRequired: true,
    };
  }

  if (graph?.ready.length) {
    const next = graph.ready[0]!;
    const autoPaused = autoState?.enabled === false;
    const route = `/projects/${encodeURIComponent(projectId)}/auto`;
    const detail = autoPaused
      ? `${next.title} is uitvoerbaar, maar Auto Mode staat uit. ProjectBrain start dit niet vanzelf totdat je de uitvoering hervat.`
      : `${next.title} is uitvoerbaar. ProjectBrain kiest deze stap vanwege de huidige prioriteit en afhankelijkheden.`;
    return {
      ...common,
      kind: "queued",
      lifecycle: "ready",
      label: autoPaused ? "Gepauzeerd" : "Klaar voor uitvoering",
      headline: autoPaused
        ? `${graph.ready.length} werkitem${graph.ready.length === 1 ? " wacht" : "s wachten"} tot Auto Mode wordt ingeschakeld.`
        : `${graph.ready.length} werkitem${graph.ready.length === 1 ? " is" : "s zijn"} veilig uitvoerbaar.`,
      detail,
      primaryLabel: autoPaused ? "Auto Mode openen" : "Uitvoering bekijken",
      primaryRoute: route,
      nextExpectedAction: autoPaused ? "Schakel Auto Mode in om het werk claimbaar te maken." : "De volgende beschikbare uitvoerder kan deze stap claimen.",
      diagnosis: diagnosis(autoPaused ? "policy_boundary" : "executor_offline", autoPaused ? "Auto Mode staat uit" : "Werk is klaar voor uitvoering", detail, autoPaused ? "warning" : "info", autoPaused ? "Auto Mode openen" : "Uitvoering bekijken", route),
      userActionRequired: false,
    };
  }

  if (graph && graph.counts.total > 0 && graph.counts.done + graph.counts.future >= graph.counts.total && options.completionStatus === "complete") {
    const route = baseRoute("results");
    const detail = "Alle vereiste en committed werk is afgerond en de Definition of Done is bevestigd.";
    return {
      ...common,
      kind: "ready",
      lifecycle: "done",
      label: canonicalLifecycleCopy.done.label,
      headline: "Dit project is daadwerkelijk klaar.",
      detail,
      primaryLabel: "Resultaten bekijken",
      primaryRoute: route,
      diagnosis: diagnosis("roadmap_complete", "De Definition of Done is bereikt", detail, "info", "Resultaten bekijken", route),
      userActionRequired: false,
    };
  }

  const blockingNode = graph?.blockers.find((node) => (node.scope === "required" || node.scope === "committed") && (node.executionEligibility === "waiting" || node.executionEligibility === "blocked"));
  if (blockingNode) {
    const external = blockingNode?.blockingStatus === "external";
    const policyBoundary = blockingNode.executionEligibility === "blocked" && /suppressed|policy|outside required/i.test(blockingNode.blockReason ?? "");
    const detail = blockingNode?.blockReason
      ? summarizeTechnicalBlocker(blockingNode.blockReason)
      : external
        ? "ProjectBrain wacht op een extern systeem en probeert opnieuw wanneer het beschikbaar is."
        : "Werk heeft nog een open afhankelijkheid. ProjectBrain kiest ander veilig werk zodra dat mogelijk is.";
    if (blockingNode.executionEligibility === "blocked" && !policyBoundary) {
      return {
        ...common,
        kind: "blocked",
        lifecycle: "failed",
        label: canonicalLifecycleCopy.failed.label,
        headline: "Een werkitem kan niet automatisch verder.",
        detail,
        primaryLabel: "Herstel bekijken",
        primaryRoute: `/projects/${encodeURIComponent(projectId)}/auto`,
        nextExpectedAction: "ProjectBrain bewaart de foutcontext en kiest herstelwerk of escaleert wanneer dat nodig is.",
        diagnosis: diagnosis("failed_work", "Herstel of replanning is nodig", detail, "warning", "Herstel bekijken", `/projects/${encodeURIComponent(projectId)}/auto`),
        userActionRequired: false,
      };
    }
    return {
      ...common,
      kind: external ? "waiting_external" : "queued",
      lifecycle: "waiting",
      label: canonicalLifecycleCopy.waiting.label,
      headline: external ? "ProjectBrain wacht op een extern systeem." : "Werk wacht op een afhankelijkheid.",
      detail,
      primaryLabel: "Voortgang bekijken",
      primaryRoute: baseRoute("overview"),
      nextExpectedAction: external ? "ProjectBrain controleert de externe afhankelijkheid opnieuw." : "Zodra de afhankelijkheid klaar is, wordt de volgende stap opnieuw gepland.",
      diagnosis: diagnosis(external ? "ci_waiting" : "dependency_waiting", external ? "Een extern systeem moet eerst reageren" : "Een afhankelijkheid houdt het werk tegen", detail, "info", "Voortgang bekijken", baseRoute("overview")),
      userActionRequired: false,
    };
  }

  if (autoLifecycle === "done" || recentResult) {
    const route = baseRoute("results");
    const detail = recentResult
      ? `${recentResult.title} is afgerond. Bekijk het resultaat of geef een volgende opdracht.`
      : canonicalLifecycleCopy.done.description;
    return {
      ...common,
      kind: "ready",
      lifecycle: "done",
      label: canonicalLifecycleCopy.done.label,
      headline: recentResult ? `${recentResult.title} is afgerond.` : "De autonome roadmap is afgerond.",
      detail,
      primaryLabel: "Resultaat bekijken",
      primaryRoute: route,
      progress: progressFor(autoState, currentDelivery) ?? (recentResult ? 100 : undefined),
      diagnosis: diagnosis("roadmap_complete", "Er is niets meer actief", detail, "info", "Resultaat bekijken", route),
      userActionRequired: false,
    };
  }

  const route = baseRoute("workspace");
  const detail = "Beschrijf wat je wilt bereiken; ProjectBrain bepaalt zelf de technische route.";
  return {
    ...common,
    kind: "ready",
    lifecycle: "ready",
    label: canonicalLifecycleCopy.ready.label,
    headline: "Je project is klaar voor de volgende opdracht.",
    detail,
    primaryLabel: "Nieuwe opdracht",
    primaryRoute: route,
    diagnosis: diagnosis("no_runnable_work", "Er staat nu niets klaar om uit te voeren", detail, "info", "Nieuwe opdracht", route),
    userActionRequired: false,
  };
};
