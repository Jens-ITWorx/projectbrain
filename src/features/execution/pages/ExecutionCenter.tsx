"use client";

import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { labRoutesAvailable } from "@/shared/lib/labRoutes";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCopy,
  Download,
  FileText,
  ListChecks,
  MessageSquareText,
  PackageCheck,
  PlayCircle,
  Route,
  ShieldCheck,
  Sparkles,
  Table2,
  Target,
  TerminalSquare,
  Workflow,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { PageHeader } from "@/components/ui/PageHeader";
import { BuildLoopActionRail } from "@/shared/components/BuildLoopActionRail";
import { ProjectRouteFallback } from "@/shared/components/ProjectRouteFallback";
import { useProject } from "@/shared/contexts/ProjectContext";
import { useOperationRuntime } from "@/features/operations/lib/operationRuntime";
import RuntimeExecutionQueue from "@/features/operations/pages/RuntimeExecutionQueue";
import RuntimeHandoffBuilder from "@/features/operations/pages/RuntimeHandoffBuilder";
import RuntimeContextPromptPilot from "@/features/operations/pages/RuntimeContextPromptPilot";
import RuntimeDeliveryPlan from "@/features/operations/pages/RuntimeDeliveryPlan";
import { formatSkillsForCodexHandoff, getActiveProjectSkills, getSkillCoverageSummary } from "@/shared/lib/codexSkills";
import { getBuildLoopStatus } from "@/shared/lib/buildLoop";
import { getBuildLoopModuleExplanation } from "@/shared/lib/buildLoopWalkthrough";
import { formatCodexSessionPackMarkdown } from "@/shared/lib/codexSessionPack";
import { downloadCodexSessionPackZip } from "@/shared/lib/codexSessionPackExport";
import { showSuccess } from "@/utils/toast";
import { isRealProjectDataMode } from "@/shared/contexts/useProjectDataSource";
import { useProjectReviewQueueData } from "@/shared/hooks/useProjectData";

const approvalRank = {
  accepted: 0,
  converted: 1,
  merged: 2,
  edited: 3,
  pending: 4,
  rejected: 5,
  blocked: 6,
} as const;

const downloadText = (filename: string, content: string) => {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

const ExecutionCenter = () => {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { projects, contextPacks, generateFirstImplementationTask, generateCodexHandoff, generateHandoffReview, createBrowserBridgeSession } = useProject();
  const project = projects.find((item) => item.id === projectId);
  const liveReviews = useProjectReviewQueueData(projectId);
  const runtime = useOperationRuntime(projectId);
  const [markdownPreview, setMarkdownPreview] = useState("");

  const starterReviews = isRealProjectDataMode ? liveReviews.data ?? [] : project?.starterReviewItems ?? [];
  const firstImplementationItem = starterReviews.find((item) => item.source === "Guided start execution flow");
  const acceptedStarterReviews = starterReviews
    .filter((item) => ["accepted", "converted", "merged", "edited"].includes(item.attribution?.approvalState ?? "pending"))
    .sort((a, b) => (approvalRank[a.attribution?.approvalState as keyof typeof approvalRank] ?? 9) - (approvalRank[b.attribution?.approvalState as keyof typeof approvalRank] ?? 9));
  const pendingStarterReviews = starterReviews.filter((item) => !item.attribution?.approvalState || item.attribution.approvalState === "pending");
  const activeContextPack = contextPacks.find((pack) => pack.id === project?.activeContextPackId) ?? contextPacks.find((pack) => pack.projectId === project?.id);
  const openRuntimeTodos = runtime.todoItems.filter((item) => item.status !== "done");
  const acceptedTruthWithoutHandoff = runtime.truthItems.filter(
    (truth) => !runtime.handoffBundles.some((bundle) => bundle.sourceTruthItemIds.includes(truth.id)),
  );
  const activeSkills = project ? getActiveProjectSkills(project) : [];
  const skillCoverage = project ? getSkillCoverageSummary(project, activeSkills) : undefined;
  const activeHandoffs = (project?.codexHandoffs ?? []).filter((handoff) => !handoff.archived);
  const recommendedHandoff = activeHandoffs.sort((left, right) => right.qualityScore.score - left.qualityScore.score)[0];
  const recommendedReview = recommendedHandoff ? (project?.handoffReviews ?? []).find((review) => review.handoffId === recommendedHandoff.id && !review.archived) : undefined;
  const activeSessionPacks = (project?.codexSessionPacks ?? []).filter((pack) => !pack.archived);
  const recommendedSessionPack = recommendedHandoff
    ? activeSessionPacks.find((pack) => pack.linkedHandoffId === recommendedHandoff.id) ?? activeSessionPacks[0]
    : activeSessionPacks[0];
  const activeExecutionFeedback = (project?.codexExecutionFeedback ?? []).filter((feedback) => !feedback.archived);
  const latestFeedback = activeExecutionFeedback[0];
  const buildLoopStatus = project ? getBuildLoopStatus(project) : undefined;
  const nextDeliveryPackage = (project?.repoDeliveryPackages ?? []).find((deliveryPackage) => deliveryPackage.status !== "archived");
  const moduleExplanation = getBuildLoopModuleExplanation("execution-center");

  const executionReadiness = useMemo(() => {
    const checks = [
      { label: "Eerste uitvoeringstaak bestaat", passed: Boolean(firstImplementationItem), route: project ? `/projects/${project.id}/workspace?next=implementation` : "/projects" },
      { label: "Beoordelingen bevatten goedgekeurde invoer voor uitvoering", passed: acceptedStarterReviews.length > 0 || runtime.truthItems.length > 0, route: project ? `/projects/${project.id}/review-queue` : "/projects" },
      { label: "Contextpakket is beschikbaar", passed: Boolean(activeContextPack), route: project ? `/projects/${project.id}/context-packs` : "/projects" },
      { label: "Uitvoeringsprofielen zijn ingesteld", passed: activeSkills.length > 0, route: project ? `/projects/${project.id}/skills` : "/projects" },
      { label: "Het profiel voor QA/QC is actief", passed: Boolean(skillCoverage?.hasQaSkill), route: project ? `/projects/${project.id}/skills` : "/projects" },
      { label: "Leveringswachtrij bevat werk", passed: openRuntimeTodos.length > 0 || acceptedTruthWithoutHandoff.length > 0, route: project ? `/projects/${project.id}/runtime` : "/projects" },
    ];
    return {
      checks,
      score: Math.round((checks.filter((check) => check.passed).length / checks.length) * 100),
    };
  }, [acceptedStarterReviews.length, acceptedTruthWithoutHandoff.length, activeContextPack, activeSkills.length, firstImplementationItem, openRuntimeTodos.length, project, runtime.truthItems.length, skillCoverage?.hasQaSkill]);

  if (!project) return <ProjectRouteFallback projectId={projectId} />;

  const firstSlice = project.firstRun?.firstSlice ?? project.workspaceState?.primaryObjective ?? project.description;
  const executionMarkdown = [
    `# ${project.name} — Execution Brief`,
    "",
    `Generated: ${new Date().toISOString()}`,
    "",
    "## First slice",
    firstSlice,
    "",
    "## Readiness",
    `Score: ${executionReadiness.score}%`,
    ...executionReadiness.checks.map((check) => `- ${check.passed ? "[x]" : "[ ]"} ${check.label}`),
    "",
    "## Review-gated execution inputs",
    ...(acceptedStarterReviews.length
      ? acceptedStarterReviews.map((item) => `- ${item.title} — ${item.attribution.approvalState}: ${item.description}`)
      : ["- No accepted starter review input yet."]),
    "",
    "## Runtime work",
    `- Open runtime todos: ${openRuntimeTodos.length}`,
    `- Accepted truth without handoff: ${acceptedTruthWithoutHandoff.length}`,
    `- Handoff bundles: ${runtime.handoffBundles.length}`,
    "",
    "## Active Codex Skills",
    skillCoverage?.summary ?? "No skill coverage summary.",
    ...activeSkills.map((skill) => `- ${skill.name}: ${skill.description}`),
    "",
    "## Skill validation commands",
    ...(skillCoverage?.validationCommands.length ? skillCoverage.validationCommands.map((command) => `- ${command}`) : ["- No skill validation commands selected."]),
    "",
    formatSkillsForCodexHandoff(activeSkills),
    "",
    "## Recommended next prompt",
    activeContextPack
      ? `Use context pack "${activeContextPack.title}" and execute only the first slice. Keep output reviewable and include changed files, validation evidence and rollback notes.`
      : "Create or select a context pack first, then execute only the first slice with validation evidence and rollback notes.",
  ].join("\n");

  const copyExecutionBrief = async () => {
    setMarkdownPreview(executionMarkdown);
    try {
      await navigator.clipboard?.writeText(executionMarkdown);
      showSuccess("Uitvoeringsbriefing gekopieerd");
    } catch {
      showSuccess("Uitvoeringsbriefing voorbereid; klembord niet beschikbaar");
    }
  };

  const downloadExecutionBrief = () => {
    setMarkdownPreview(executionMarkdown);
    downloadText(`${project.id}-execution-brief.md`, executionMarkdown);
    showSuccess("Uitvoeringsbriefing gedownload");
  };

  const prepareFirstTask = () => {
    if (firstImplementationItem) {
      navigate(`/projects/${project.id}/review-queue`);
      return;
    }
    generateFirstImplementationTask(project.id);
    showSuccess("Eerste uitvoeringstaak ter beoordeling in de wachtrij gezet");
  };

  const createExecutionHandoff = () => {
    runtime.createHandoffBundle("codex-task", `Uitvoeringsoverdracht voor ${project.name}`);
    showSuccess("Uitvoeringsoverdracht gemaakt vanuit geaccepteerde systeemcontext");
  };

  const generateQualityHandoff = () => {
    const sourceId = nextDeliveryPackage?.id ?? project.repoWorkPlans?.find((plan) => plan.status !== "archived")?.id ?? project.repoStateSnapshots?.find((snapshot) => snapshot.status !== "archived")?.id;
    const sourceType = nextDeliveryPackage ? "delivery-package" : project.repoWorkPlans?.some((plan) => plan.id === sourceId) ? "work-plan" : "repo-state-snapshot";
    if (!sourceId) {
      navigate(`/projects/${project.id}/repo-builder`);
      return;
    }
    const handoff = generateCodexHandoff(project.id, { sourceType, sourceId });
    if (handoff) {
      setMarkdownPreview(handoff.promptText);
      showSuccess("Codex-overdracht gemaakt");
    }
  };

  const copyNextCodexPrompt = async () => {
    if (recommendedSessionPack) {
      const markdown = formatCodexSessionPackMarkdown(recommendedSessionPack);
      setMarkdownPreview(markdown);
      await navigator.clipboard?.writeText(markdown);
      showSuccess("Codex-sessiepakket gekopieerd");
      return;
    }
    if (!recommendedHandoff) {
      generateQualityHandoff();
      return;
    }
    setMarkdownPreview(recommendedHandoff.promptText);
    await navigator.clipboard?.writeText(recommendedHandoff.promptText);
    showSuccess(recommendedReview?.decision === "approved" ? "Goedgekeurde Codex-prompt gekopieerd" : "Codex-prompt gekopieerd; goedkeuring van de beoordeling blijft aanbevolen");
  };

  const downloadRecommendedSessionPackZip = () => {
    if (!recommendedSessionPack) return;
    downloadCodexSessionPackZip(recommendedSessionPack);
    showSuccess("Zip van sessiepakket gedownload");
  };

  const prepareBrowserBridge = () => {
    if (!recommendedSessionPack) {
      navigate(`/projects/${project.id}/session-packs`);
      return;
    }
    const session = createBrowserBridgeSession(project.id, recommendedSessionPack.id, "chatgpt");
    if (session) {
      showSuccess("Browserkoppeling zonder API-kosten voorbereid");
      navigate(`/projects/${project.id}/browser-bridge`);
    }
  };

  const generateImpactReview = () => {
    if (!recommendedHandoff) {
      generateQualityHandoff();
      return;
    }
    const review = generateHandoffReview(project.id, recommendedHandoff.id);
    if (review) {
      setMarkdownPreview(`Impact review: ${review.title}\nRisk: ${review.riskSummary.highestRisk}\nValidation: ${review.validationCoverage.coverageScore}%\nDecision: ${review.decision}`);
      showSuccess("Impactbeoordeling gemaakt");
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Uitvoering"
        subtitle="Zet beoordeelde context om in de volgende uitvoeringsoverdracht zonder de beoordelingspoort te verliezen."
        actions={
          <div className="flex flex-wrap gap-2 sm:justify-end">
            <Button size="sm" data-page-primary="true" onClick={prepareFirstTask}>
              <PlayCircle size={14} className="mr-2" />
              {firstImplementationItem ? "Eerste taak beoordelen" : "Eerste taak genereren"}
            </Button>
            <Button size="sm" variant="outline" onClick={copyExecutionBrief}>
              <ClipboardCopy size={14} className="mr-2" />Briefing kopiëren
            </Button>
            <Button size="sm" variant="outline" onClick={downloadExecutionBrief}>
              <Download size={14} className="mr-2" />Briefing downloaden
            </Button>
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/build-loop`)}>
              <Workflow size={14} className="mr-2" />Uitvoeringscyclus bekijken
            </Button>
          </div>
        }
      />

      <BuildLoopActionRail
        projectId={project.id}
        activeStep="execution"
        promptCount={recommendedHandoff || recommendedSessionPack ? 1 : 0}
        handoffCount={activeHandoffs.length}
        sessionPackCount={activeSessionPacks.length}
        executionCount={openRuntimeTodos.length || acceptedTruthWithoutHandoff.length ? 1 : 0}
        feedbackCount={activeExecutionFeedback.length}
        reviewCount={starterReviews.length + (project.handoffReviews ?? []).filter((review) => !review.archived).length}
        truthCount={activeExecutionFeedback.filter((feedback) => feedback.evidenceStatus === "accepted").length}
        currentStateCount={latestFeedback?.evidenceStatus === "accepted" ? 1 : 0}
        title="Uitvoering blijft binnen de uitvoeringscyclus"
        description="Voer de gekozen prompt of het sessiepakket uit en kom terug met gewijzigde bestanden, controle-uitvoer en vervolgbewijs in plaats van uitvoering als eindpunt te zien."
      />

      <Card className="">
        <CardHeader>
          <CardTitle>{moduleExplanation.title}</CardTitle>
          <CardDescription>
            Gebruik dit wanneer {moduleExplanation.useWhen} Resultaat: {moduleExplanation.outputs} Volgende stap: {moduleExplanation.nextStep}
          </CardDescription>
        </CardHeader>
      </Card>

      <Card className="">
        <CardHeader>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2"><Target size={18} /> Brug van start naar uitvoering</CardTitle>
              <CardDescription className="mt-1 max-w-3xl">
                Deze pagina verbindt de begeleide start, Bronnen, Beoordelingen, contextpakketten, Promptbouwer en systeemoverdracht tot één leveringspad.
              </CardDescription>
            </div>
            <Badge className="w-fit text-sm">{executionReadiness.score}% gereed</Badge>
          </div>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-4">
          {executionReadiness.checks.map((check, index) => (
            <button key={check.label} type="button" onClick={() => navigate(check.route)} className="rounded-xl border bg-background p-3 text-left transition hover:border-primary/50">
              <div className="flex items-center justify-between gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-muted text-xs font-semibold">{index + 1}</span>
                <Badge variant={check.passed ? "secondary" : "outline"}>{check.passed ? "ready" : "needed"}</Badge>
              </div>
              <p className="mt-3 text-sm font-semibold">{check.label}</p>
            </button>
          ))}
        </CardContent>
      </Card>

      <Card className={skillCoverage?.hasQaSkill ? "" : "bg-warning/10"}>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Sparkles size={18} /> Actieve uitvoeringsprofielen</CardTitle>
          <CardDescription>
            Uitvoeringsbriefings bevatten de instructies van deze profielen, controlecommando's en items van de kwaliteitschecklist.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {activeSkills.map((skill) => <Badge key={skill.id} variant="secondary">{skill.name}</Badge>)}
            {!activeSkills.length ? <Badge variant="outline">Geen actieve profielen</Badge> : null}
          </div>
          {!skillCoverage?.hasQaSkill ? (
            <div className="rounded-lg border border-warning/30 bg-background p-3 text-sm text-warning">
              Er is geen QA/QC-profiel actief voor dit uitvoeringspad. Schakel qa-qc-review in voordat je een leveringspakket als gereed beschouwt.
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/skills`)}>Profielen instellen</Button>
            <Button size="sm" variant="outline" onClick={() => setMarkdownPreview(formatSkillsForCodexHandoff(activeSkills))}>Profielblok bekijken</Button>
          </div>
        </CardContent>
      </Card>

      <Card className={recommendedHandoff?.warnings.length ? "bg-warning/10" : ""}>
        <CardHeader>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2"><TerminalSquare size={18} /> Kwaliteitscontrole van Codex-overdrachten</CardTitle>
              <CardDescription>
                Uitvoering moet gecontroleerde overdrachten gebruiken met toegestane bestanden, verboden wijzigingen, controlematrix, rollback en een vast rapportformaat.
              </CardDescription>
            </div>
            <Badge className="w-fit">{recommendedHandoff ? `${recommendedHandoff.qualityScore.score}% kwaliteit` : "overdracht nodig"}</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
              {recommendedHandoff ? (
            <>
              <p className="font-semibold">{recommendedHandoff.title}</p>
              <p className="text-muted-foreground">{recommendedHandoff.objective}</p>
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline">{recommendedHandoff.sourceType}</Badge>
                <Badge variant="outline">{recommendedHandoff.allowedFiles.length} toegestane bestanden</Badge>
                <Badge variant={recommendedHandoff.warnings.length ? "destructive" : "secondary"}>{recommendedHandoff.warnings.length} {recommendedHandoff.warnings.length === 1 ? "waarschuwing" : "waarschuwingen"}</Badge>
                <Badge variant={recommendedReview?.decision === "approved" ? "secondary" : "destructive"}>{recommendedReview ? `review ${recommendedReview.decision}` : "geen impactbeoordeling"}</Badge>
                {recommendedReview ? <Badge variant="outline">risico {recommendedReview.riskSummary.highestRisk}</Badge> : null}
                {recommendedReview ? <Badge variant="outline">controle {recommendedReview.validationCoverage.coverageScore}%</Badge> : null}
              </div>
              {recommendedReview?.decision !== "approved" ? (
                <div className="rounded-lg border border-warning/30 bg-background p-3 text-warning">
                  Aanbevolen: keur de impactbeoordeling goed voordat je deze prompt uitvoert.
                </div>
              ) : null}
              {recommendedHandoff.warnings.length ? (
                <ul className="list-disc space-y-1 pl-5 text-warning">
                  {recommendedHandoff.warnings.slice(0, 4).map((warning) => <li key={warning}>{warning}</li>)}
                </ul>
              ) : null}
            </>
          ) : (
            <p className="text-muted-foreground">Er bestaat nog geen Codex-overdracht. Maak er een vanuit het volgende leveringspakket, werkplan of momentopname van de repositorytoestand voordat je een buildprompt kopieert.</p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={copyNextCodexPrompt}><ClipboardCopy size={14} className="mr-2" />Volgende Codex-prompt kopiëren</Button>
            <Button size="sm" variant="outline" onClick={generateQualityHandoff}><Sparkles size={14} className="mr-2" />Overdracht genereren</Button>
            <Button size="sm" variant="outline" onClick={generateImpactReview}><Table2 size={14} className="mr-2" />Impact beoordelen</Button>
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/handoffs`)}>Codex-overdracht openen</Button>
          </div>
        </CardContent>
      </Card>

      <Card className={recommendedSessionPack?.warnings.length ? "bg-warning/10" : ""}>
        <CardHeader>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2"><PackageCheck size={18} /> Codex-sessiepakket</CardTitle>
              <CardDescription>
                Het uitvoerbare pakket combineert overdracht, impactbeoordeling, controleplan, rollbacknotities en feedbacksjabloon voor de volgende Codex-sessie.
              </CardDescription>
            </div>
            <Badge className="w-fit">{recommendedSessionPack ? `${recommendedSessionPack.qualityScore.score}% pakket` : "pakket nodig"}</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {recommendedSessionPack ? (
            <>
              <p className="font-semibold">{recommendedSessionPack.title}</p>
              <p className="text-muted-foreground">{recommendedSessionPack.objective}</p>
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline">{recommendedSessionPack.sections.length} secties</Badge>
                <Badge variant="outline">{recommendedSessionPack.allowedFiles.length} toegestane bestanden</Badge>
                <Badge variant="outline">{recommendedSessionPack.validationPlan.requiredCommands.length} controles</Badge>
                <Badge variant={recommendedSessionPack.linkedHandoffReviewId ? "secondary" : "destructive"}>{recommendedSessionPack.linkedHandoffReviewId ? "beoordeling gekoppeld" : "beoordeling ontbreekt"}</Badge>
                <Badge variant={recommendedSessionPack.warnings.length ? "destructive" : "secondary"}>{recommendedSessionPack.warnings.length} {recommendedSessionPack.warnings.length === 1 ? "waarschuwing" : "waarschuwingen"}</Badge>
              </div>
            </>
          ) : (
            <p className="text-muted-foreground">Er bestaat nog geen sessiepakket voor de aanbevolen overdracht. Maak er een nadat de impactbeoordeling is goedgekeurd en voer dat pakket daarna uit in Codex.</p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={copyNextCodexPrompt}><ClipboardCopy size={14} className="mr-2" />In Codex uitvoeren</Button>
            {recommendedSessionPack ? (
              <Button size="sm" variant="outline" onClick={downloadRecommendedSessionPackZip}>
                <Download size={14} className="mr-2" />Zip downloaden
              </Button>
            ) : null}
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/session-packs`)}>
              <PackageCheck size={14} className="mr-2" />Sessiepakketten openen
            </Button>
            {recommendedSessionPack ? (
              <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/execution-feedback?sessionPackId=${recommendedSessionPack.id}`)}>
                Feedback toevoegen voor pakket
              </Button>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <Card className="">
        <CardHeader>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2"><MessageSquareText size={18} /> Browserkoppeling zonder API-kosten</CardTitle>
              <CardDescription>
                Voer het gekozen sessiepakket uit in ChatGPT of Codex via je eigen browsersessie. ProjectBrain bereidt alleen prompts voor en verwerkt geplakte antwoorden; uitvoeringsbewijs moet nog steeds beoordeeld worden.
              </CardDescription>
            </div>
            <Badge className="w-fit" variant="secondary">onder controle van de gebruiker</Badge>
          </div>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {labRoutesAvailable ? <Button size="sm" onClick={prepareBrowserBridge}>
            <MessageSquareText size={14} className="mr-2" />Koppeling voorbereiden
          </Button> : null}
          {labRoutesAvailable ? <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/browser-bridge`)}>
            Browserkoppeling openen
          </Button> : null}
          <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/execution-feedback`)}>
            Resultaat als feedback plakken
          </Button>
        </CardContent>
      </Card>

      <Card className={latestFeedback?.evidenceStatus === "accepted" ? "" : ""}>
        <CardHeader>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2"><Table2 size={18} /> Uitvoeringsresultaat van Codex</CardTitle>
              <CardDescription>
                Sluit de uitvoeringscyclus af door Codex-eindrapporten, opgegeven gewijzigde bestanden, controle-uitvoer en vervolgacties vast te leggen als door de gebruiker aangeleverd bewijs.
              </CardDescription>
            </div>
            <Badge className="w-fit">{latestFeedback ? latestFeedback.evidenceStatus : "feedback nodig"}</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {latestFeedback ? (
            <>
              <p className="font-semibold">{latestFeedback.title}</p>
              <p className="text-muted-foreground">{latestFeedback.summary}</p>
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline">uitkomst {latestFeedback.outcome}</Badge>
                <Badge variant="outline">{latestFeedback.changedFiles.length} gewijzigde bestanden</Badge>
                <Badge variant="outline">{latestFeedback.validationResults.filter((item) => item.status === "passed").length}/{latestFeedback.validationResults.length} controles geslaagd</Badge>
                <Badge variant={latestFeedback.followUps.length ? "destructive" : "secondary"}>{latestFeedback.followUps.length} vervolgacties</Badge>
              </div>
              {latestFeedback.followUps.length ? (
                <ul className="list-disc space-y-1 pl-5 text-warning">
                  {latestFeedback.followUps.slice(0, 4).map((item) => <li key={item.id}>{item.title}</li>)}
                </ul>
              ) : null}
            </>
          ) : (
            <p className="text-muted-foreground">Er is nog geen uitvoeringsresultaat vastgelegd. Plak na het uitvoeren van Codex het eindrapport voordat je naar het volgende pakket gaat.</p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/execution-feedback`)}>Uitvoeringsresultaat openen</Button>
            {buildLoopStatus ? <Button size="sm" variant="outline" onClick={() => navigate(buildLoopStatus.recommendedAction.route)}>{buildLoopStatus.recommendedAction.label}</Button> : null}
            <Button size="sm" variant="outline" disabled={!recommendedHandoff} onClick={() => navigate(`/projects/${project.id}/execution-feedback`)}>Feedback toevoegen voor overdracht</Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><ShieldCheck size={18} /> Uitvoeringsinvoer met beoordelingspoort</CardTitle>
            <CardDescription>Alleen geaccepteerde, bewerkte, samengevoegde of omgezette beoordelingsitems van de start worden als uitvoeringsinvoer gebruikt.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {acceptedStarterReviews.length ? acceptedStarterReviews.slice(0, 6).map((item) => (
              <div key={item.id} className="pb-tile p-3 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">{item.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{item.description}</p>
                  </div>
                  <Badge>{item.attribution.approvalState}</Badge>
                </div>
              </div>
            )) : (
              <div className="rounded-lg border border-dashed bg-muted/20 p-4 text-sm text-muted-foreground">
                Nog geen geaccepteerde startinvoer. Begin met het beoordelen van openstaande kandidaten voor bronnen, documenten of de eerste taak.
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/review-queue`)}>
                <ListChecks size={14} className="mr-2" />Beoordelingen openen
              </Button>
              <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/source-library`)}>
                <FileText size={14} className="mr-2" />Bronnen toevoegen
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Sparkles size={18} /> Volgende uitvoeringsstap</CardTitle>
            <CardDescription>Kies de veiligste volgende stap voor de uitvoering.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="pb-tile p-3">
              <p className="text-xs text-muted-foreground">Eerste deel</p>
              <p className="mt-1 font-medium">{firstSlice}</p>
            </div>
            <Button className="w-full justify-start" onClick={() => navigate(activeContextPack ? `/projects/${project.id}/prompts?contextPackId=${activeContextPack.id}&objective=${encodeURIComponent(firstSlice)}` : `/projects/${project.id}/prompts`)}>
              <Route size={14} className="mr-2" />Promptbouwer openen
            </Button>
            <Button variant="outline" className="w-full justify-start" onClick={createExecutionHandoff}>
              <ArrowRight size={14} className="mr-2" />Uitvoeringsoverdracht maken
            </Button>
            <Button variant="outline" className="w-full justify-start" onClick={() => navigate(`/projects/${project.id}/history`)}>
              <CheckCircle2 size={14} className="mr-2" />Leveringsgeschiedenis openen
            </Button>
            <div className="pb-tile p-3 text-xs text-muted-foreground">
              Openstaande beoordelingen van de start: {pendingStarterReviews.length}. Openstaande systeemtaken: {openRuntimeTodos.length}. Vastgestelde projectkennis zonder overdracht: {acceptedTruthWithoutHandoff.length}.
            </div>
          </CardContent>
        </Card>
      </div>

      <RuntimeExecutionQueue projectId={project.id} />
      <RuntimeDeliveryPlan projectId={project.id} />

      <div className="grid gap-4 lg:grid-cols-2">
        <RuntimeHandoffBuilder projectId={project.id} compact />
        <RuntimeContextPromptPilot projectId={project.id} compact />
      </div>

      {markdownPreview ? (
        <Card>
          <CardHeader>
            <CardTitle>Voorbeeld van de uitvoeringsbriefing</CardTitle>
            <CardDescription>Dit is de exacte markdown die voor de uitvoeringsoverdracht wordt gekopieerd of gedownload.</CardDescription>
          </CardHeader>
          <CardContent>
            <pre className="pb-tile max-h-96 overflow-auto whitespace-pre-wrap p-3 text-xs text-muted-foreground">{markdownPreview}</pre>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
};

export default ExecutionCenter;
