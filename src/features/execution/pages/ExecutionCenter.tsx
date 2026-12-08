"use client";

import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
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
      { label: "First implementation task exists", passed: Boolean(firstImplementationItem), route: project ? `/projects/${project.id}/workspace?next=implementation` : "/projects" },
      { label: "Review queue has approved execution input", passed: acceptedStarterReviews.length > 0 || runtime.truthItems.length > 0, route: project ? `/projects/${project.id}/review-queue` : "/projects" },
      { label: "Context pack is available", passed: Boolean(activeContextPack), route: project ? `/projects/${project.id}/context-packs` : "/projects" },
      { label: "Codex Skills are configured", passed: activeSkills.length > 0, route: project ? `/projects/${project.id}/skills` : "/projects" },
      { label: "QA/QC skill is active", passed: Boolean(skillCoverage?.hasQaSkill), route: project ? `/projects/${project.id}/skills` : "/projects" },
      { label: "Delivery queue has work", passed: openRuntimeTodos.length > 0 || acceptedTruthWithoutHandoff.length > 0, route: project ? `/projects/${project.id}/runtime` : "/projects" },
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
      showSuccess("Execution brief copied");
    } catch {
      showSuccess("Execution brief prepared; clipboard unavailable");
    }
  };

  const downloadExecutionBrief = () => {
    setMarkdownPreview(executionMarkdown);
    downloadText(`${project.id}-execution-brief.md`, executionMarkdown);
    showSuccess("Execution brief downloaded");
  };

  const prepareFirstTask = () => {
    if (firstImplementationItem) {
      navigate(`/projects/${project.id}/review-queue`);
      return;
    }
    generateFirstImplementationTask(project.id);
    showSuccess("First implementation task queued for review");
  };

  const createExecutionHandoff = () => {
    runtime.createHandoffBundle("codex-task", `Execution handoff for ${project.name}`);
    showSuccess("Execution handoff created from accepted runtime context");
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
      showSuccess("Codex handoff generated");
    }
  };

  const copyNextCodexPrompt = async () => {
    if (recommendedSessionPack) {
      const markdown = formatCodexSessionPackMarkdown(recommendedSessionPack);
      setMarkdownPreview(markdown);
      await navigator.clipboard?.writeText(markdown);
      showSuccess("Codex session pack copied");
      return;
    }
    if (!recommendedHandoff) {
      generateQualityHandoff();
      return;
    }
    setMarkdownPreview(recommendedHandoff.promptText);
    await navigator.clipboard?.writeText(recommendedHandoff.promptText);
    showSuccess(recommendedReview?.decision === "approved" ? "Approved Codex prompt copied" : "Codex prompt copied; review approval is still recommended");
  };

  const downloadRecommendedSessionPackZip = () => {
    if (!recommendedSessionPack) return;
    downloadCodexSessionPackZip(recommendedSessionPack);
    showSuccess("Session pack ZIP downloaded");
  };

  const prepareBrowserBridge = () => {
    if (!recommendedSessionPack) {
      navigate(`/projects/${project.id}/session-packs`);
      return;
    }
    const session = createBrowserBridgeSession(project.id, recommendedSessionPack.id, "chatgpt");
    if (session) {
      showSuccess("No API cost browser bridge prepared");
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
      showSuccess("Impact review generated");
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Execution Center"
        subtitle="Turn reviewed context into the next implementation handoff without losing the review gate."
        actions={
          <div className="flex flex-wrap justify-end gap-2">
            <Button size="sm" data-page-primary="true" onClick={prepareFirstTask}>
              <PlayCircle size={14} className="mr-2" />
              {firstImplementationItem ? "Review first task" : "Generate first task"}
            </Button>
            <Button size="sm" variant="outline" onClick={copyExecutionBrief}>
              <ClipboardCopy size={14} className="mr-2" />Copy brief
            </Button>
            <Button size="sm" variant="outline" onClick={downloadExecutionBrief}>
              <Download size={14} className="mr-2" />Download brief
            </Button>
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/build-loop`)}>
              <Workflow size={14} className="mr-2" />View build loop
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
        title="Execution stays inside the build loop"
        description="Run the selected prompt or session pack, then return with changed files, validation output and follow-up evidence instead of treating execution as the finish line."
      />

      <Card className="border-l-4 border-l-violet-500 bg-violet-50/40">
        <CardHeader>
          <CardTitle>{moduleExplanation.title}</CardTitle>
          <CardDescription>
            Use this when: {moduleExplanation.useWhen} Outputs: {moduleExplanation.outputs} Next step: {moduleExplanation.nextStep}
          </CardDescription>
        </CardHeader>
      </Card>

      <Card className="border-l-4 border-l-primary bg-primary/5">
        <CardHeader>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2"><Target size={18} /> Start-to-execution bridge</CardTitle>
              <CardDescription className="mt-1 max-w-3xl">
                This page connects Guided Start, Source Library, Review Queue, Context Packs, Prompt Builder and runtime handoff into one delivery path.
              </CardDescription>
            </div>
            <Badge className="w-fit text-sm">{executionReadiness.score}% ready</Badge>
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

      <Card className={skillCoverage?.hasQaSkill ? "border-l-4 border-l-emerald-500" : "border-l-4 border-l-amber-500 bg-amber-50/50"}>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Sparkles size={18} /> Active Codex Skills</CardTitle>
          <CardDescription>
            Execution briefs include these skill instructions, validation commands and quality checklist items.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {activeSkills.map((skill) => <Badge key={skill.id} variant="secondary">{skill.name}</Badge>)}
            {!activeSkills.length ? <Badge variant="outline">No active skills</Badge> : null}
          </div>
          {!skillCoverage?.hasQaSkill ? (
            <div className="rounded-lg border border-amber-300 bg-background p-3 text-sm text-amber-800">
              No QA/QC skill is active for this execution path. Enable `qa-qc-review` before treating a delivery package as ready.
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/skills`)}>Configure skills</Button>
            <Button size="sm" variant="outline" onClick={() => setMarkdownPreview(formatSkillsForCodexHandoff(activeSkills))}>Preview skill block</Button>
          </div>
        </CardContent>
      </Card>

      <Card className={recommendedHandoff?.warnings.length ? "border-l-4 border-l-amber-500 bg-amber-50/50" : "border-l-4 border-l-cyan-500 bg-cyan-50/40"}>
        <CardHeader>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2"><TerminalSquare size={18} /> Codex Handoff Quality Engine</CardTitle>
              <CardDescription>
                Execution should use controlled handoffs with allowed files, forbidden changes, validation matrix, rollback and final report format.
              </CardDescription>
            </div>
            <Badge className="w-fit">{recommendedHandoff ? `${recommendedHandoff.qualityScore.score}% quality` : "handoff needed"}</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
              {recommendedHandoff ? (
            <>
              <p className="font-semibold">{recommendedHandoff.title}</p>
              <p className="text-muted-foreground">{recommendedHandoff.objective}</p>
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline">{recommendedHandoff.sourceType}</Badge>
                <Badge variant="outline">{recommendedHandoff.allowedFiles.length} allowed files</Badge>
                <Badge variant={recommendedHandoff.warnings.length ? "destructive" : "secondary"}>{recommendedHandoff.warnings.length} warnings</Badge>
                <Badge variant={recommendedReview?.decision === "approved" ? "secondary" : "destructive"}>{recommendedReview ? `review ${recommendedReview.decision}` : "no impact review"}</Badge>
                {recommendedReview ? <Badge variant="outline">risk {recommendedReview.riskSummary.highestRisk}</Badge> : null}
                {recommendedReview ? <Badge variant="outline">validation {recommendedReview.validationCoverage.coverageScore}%</Badge> : null}
              </div>
              {recommendedReview?.decision !== "approved" ? (
                <div className="rounded-lg border border-amber-300 bg-background p-3 text-amber-800">
                  Recommended to approve the impact review before executing this prompt.
                </div>
              ) : null}
              {recommendedHandoff.warnings.length ? (
                <ul className="list-disc space-y-1 pl-5 text-amber-800">
                  {recommendedHandoff.warnings.slice(0, 4).map((warning) => <li key={warning}>{warning}</li>)}
                </ul>
              ) : null}
            </>
          ) : (
            <p className="text-muted-foreground">No Codex handoff exists yet. Generate one from the next delivery package, work plan or repo state snapshot before copying a build prompt.</p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={copyNextCodexPrompt}><ClipboardCopy size={14} className="mr-2" />Copy next Codex prompt</Button>
            <Button size="sm" variant="outline" onClick={generateQualityHandoff}><Sparkles size={14} className="mr-2" />Generate handoff</Button>
            <Button size="sm" variant="outline" onClick={generateImpactReview}><Table2 size={14} className="mr-2" />Review impact</Button>
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/handoffs`)}>Open Codex Handoff</Button>
          </div>
        </CardContent>
      </Card>

      <Card className={recommendedSessionPack?.warnings.length ? "border-l-4 border-l-amber-500 bg-amber-50/50" : "border-l-4 border-l-emerald-500 bg-emerald-50/40"}>
        <CardHeader>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2"><PackageCheck size={18} /> Codex Session Pack</CardTitle>
              <CardDescription>
                The runnable bundle combines handoff, impact review, validation plan, rollback notes and feedback template for the next Codex session.
              </CardDescription>
            </div>
            <Badge className="w-fit">{recommendedSessionPack ? `${recommendedSessionPack.qualityScore.score}% pack` : "pack needed"}</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {recommendedSessionPack ? (
            <>
              <p className="font-semibold">{recommendedSessionPack.title}</p>
              <p className="text-muted-foreground">{recommendedSessionPack.objective}</p>
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline">{recommendedSessionPack.sections.length} sections</Badge>
                <Badge variant="outline">{recommendedSessionPack.allowedFiles.length} allowed files</Badge>
                <Badge variant="outline">{recommendedSessionPack.validationPlan.requiredCommands.length} validations</Badge>
                <Badge variant={recommendedSessionPack.linkedHandoffReviewId ? "secondary" : "destructive"}>{recommendedSessionPack.linkedHandoffReviewId ? "review linked" : "review missing"}</Badge>
                <Badge variant={recommendedSessionPack.warnings.length ? "destructive" : "secondary"}>{recommendedSessionPack.warnings.length} warnings</Badge>
              </div>
            </>
          ) : (
            <p className="text-muted-foreground">No session pack exists for the recommended handoff yet. Create one after the impact review is approved, then run that pack in Codex.</p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={copyNextCodexPrompt}><ClipboardCopy size={14} className="mr-2" />Run in Codex</Button>
            {recommendedSessionPack ? (
              <Button size="sm" variant="outline" onClick={downloadRecommendedSessionPackZip}>
                <Download size={14} className="mr-2" />Download ZIP
              </Button>
            ) : null}
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/session-packs`)}>
              <PackageCheck size={14} className="mr-2" />Open Session Packs
            </Button>
            {recommendedSessionPack ? (
              <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/execution-feedback?sessionPackId=${recommendedSessionPack.id}`)}>
                Add feedback for pack
              </Button>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <Card className="border-l-4 border-l-cyan-500 bg-cyan-50/40">
        <CardHeader>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2"><MessageSquareText size={18} /> No API cost browser bridge</CardTitle>
              <CardDescription>
                Run the selected session pack in ChatGPT/Codex through your own browser session. ProjectBrain only prepares prompts and parses pasted responses; execution evidence still requires review.
              </CardDescription>
            </div>
            <Badge className="w-fit" variant="secondary">user controlled</Badge>
          </div>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button size="sm" onClick={prepareBrowserBridge}>
            <MessageSquareText size={14} className="mr-2" />Prepare bridge
          </Button>
          <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/browser-bridge`)}>
            Open Browser Bridge
          </Button>
          <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/execution-feedback`)}>
            Paste result as feedback
          </Button>
        </CardContent>
      </Card>

      <Card className={latestFeedback?.evidenceStatus === "accepted" ? "border-l-4 border-l-emerald-500 bg-emerald-50/40" : "border-l-4 border-l-violet-500 bg-violet-50/40"}>
        <CardHeader>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2"><Table2 size={18} /> Codex Execution Feedback</CardTitle>
              <CardDescription>
                Close the build loop by recording Codex final reports, claimed changed files, validation output and follow-ups as user-provided evidence.
              </CardDescription>
            </div>
            <Badge className="w-fit">{latestFeedback ? latestFeedback.evidenceStatus : "feedback needed"}</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {latestFeedback ? (
            <>
              <p className="font-semibold">{latestFeedback.title}</p>
              <p className="text-muted-foreground">{latestFeedback.summary}</p>
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline">outcome {latestFeedback.outcome}</Badge>
                <Badge variant="outline">{latestFeedback.changedFiles.length} changed files</Badge>
                <Badge variant="outline">{latestFeedback.validationResults.filter((item) => item.status === "passed").length}/{latestFeedback.validationResults.length} validation passed</Badge>
                <Badge variant={latestFeedback.followUps.length ? "destructive" : "secondary"}>{latestFeedback.followUps.length} follow-ups</Badge>
              </div>
              {latestFeedback.followUps.length ? (
                <ul className="list-disc space-y-1 pl-5 text-amber-800">
                  {latestFeedback.followUps.slice(0, 4).map((item) => <li key={item.id}>{item.title}</li>)}
                </ul>
              ) : null}
            </>
          ) : (
            <p className="text-muted-foreground">No execution feedback has been captured yet. After running Codex, paste the final report before moving to the next package.</p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/execution-feedback`)}>Open Execution Feedback</Button>
            {buildLoopStatus ? <Button size="sm" variant="outline" onClick={() => navigate(buildLoopStatus.recommendedAction.route)}>{buildLoopStatus.recommendedAction.label}</Button> : null}
            <Button size="sm" variant="outline" disabled={!recommendedHandoff} onClick={() => navigate(`/projects/${project.id}/execution-feedback`)}>Add feedback for handoff</Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><ShieldCheck size={18} /> Review-gated execution inputs</CardTitle>
            <CardDescription>Only accepted, edited, merged or converted starter-review items are treated as execution input.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {acceptedStarterReviews.length ? acceptedStarterReviews.slice(0, 6).map((item) => (
              <div key={item.id} className="rounded-lg border bg-background p-3 text-sm">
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
                No accepted starter review input yet. Start by reviewing pending source, document or first-task candidates.
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/review-queue`)}>
                <ListChecks size={14} className="mr-2" />Open Review Queue
              </Button>
              <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/source-library`)}>
                <FileText size={14} className="mr-2" />Add sources
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Sparkles size={18} /> Next execution move</CardTitle>
            <CardDescription>Choose the safest next step for implementation.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="rounded-lg border bg-background p-3">
              <p className="text-xs text-muted-foreground">First slice</p>
              <p className="mt-1 font-medium">{firstSlice}</p>
            </div>
            <Button className="w-full justify-start" onClick={() => navigate(activeContextPack ? `/projects/${project.id}/prompts?contextPackId=${activeContextPack.id}&objective=${encodeURIComponent(firstSlice)}` : `/projects/${project.id}/prompts`)}>
              <Route size={14} className="mr-2" />Open Prompt Builder
            </Button>
            <Button variant="outline" className="w-full justify-start" onClick={createExecutionHandoff}>
              <ArrowRight size={14} className="mr-2" />Create execution handoff
            </Button>
            <Button variant="outline" className="w-full justify-start" onClick={() => navigate(`/projects/${project.id}/history`)}>
              <CheckCircle2 size={14} className="mr-2" />Open delivery history
            </Button>
            <div className="rounded-lg border bg-muted/20 p-3 text-xs text-muted-foreground">
              Pending starter reviews: {pendingStarterReviews.length}. Open runtime todos: {openRuntimeTodos.length}. Accepted truth without handoff: {acceptedTruthWithoutHandoff.length}.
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
            <CardTitle>Execution brief preview</CardTitle>
            <CardDescription>This is the exact markdown copied/downloaded for implementation handoff.</CardDescription>
          </CardHeader>
          <CardContent>
            <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-md border bg-muted/30 p-3 text-xs text-muted-foreground">{markdownPreview}</pre>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
};

export default ExecutionCenter;
