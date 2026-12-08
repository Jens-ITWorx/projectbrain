"use client";

import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Archive, ClipboardCopy, Download, FileArchive, FileCode2, GitBranch, MessageCircleWarning, MessageSquareText, PackageCheck, ShieldCheck, Sparkles, Table2, TerminalSquare, Workflow } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Textarea } from "@/components/ui";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { PageHeader } from "@/components/ui/PageHeader";
import { BuildLoopActionRail } from "@/shared/components/BuildLoopActionRail";
import { ProjectRouteFallback } from "@/shared/components/ProjectRouteFallback";
import { ActionGroup } from "@/shared/components/ActionGroup";
import { useProject } from "@/shared/contexts/ProjectContext";
import type { CodexHandoff, HandoffReviewDecision } from "@/shared/lib/model";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { realClient, type RealHandoffBundle } from "@/shared/api/realClient";
import { useProjectCodexTasksData, useProjectHandoffBundlesData } from "@/shared/hooks/useProjectData";
import { formatCodexHandoffMarkdown } from "@/shared/lib/codexHandoff";
import { formatHandoffReviewMarkdown } from "@/shared/lib/handoffReview";
import { getSkillNames } from "@/shared/lib/codexSkills";
import { getBuildLoopModuleExplanation } from "@/shared/lib/buildLoopWalkthrough";
import { formatCodexSessionPackMarkdown } from "@/shared/lib/codexSessionPack";
import { downloadCodexSessionPackBundle, downloadCodexSessionPackZip } from "@/shared/lib/codexSessionPackExport";
import { showSuccess } from "@/utils/toast";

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

const scoreClass = (score: number) =>
  score >= 90 ? "border-emerald-400 bg-emerald-50/60" :
  score >= 75 ? "border-blue-300 bg-blue-50/50" :
  score >= 55 ? "border-amber-300 bg-amber-50/50" :
  "border-red-300 bg-red-50/50";

const handoffStage = (handoff: CodexHandoff, hasReview: boolean, hasFeedback: boolean) => {
  if (hasFeedback) return "feedback captured";
  if (hasReview) return "ready to run";
  if (handoff.qualityScore.score >= 75) return "review impact";
  return "improve prompt";
};

const liveBundleTargetLabel: Record<RealHandoffBundle["target"], string> = {
  "context-pack": "Context pack",
  "codex-task": "Codex task",
  "current-state": "Current state",
};

const CodexHandoffs = () => {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { findProjectById, generateCodexHandoff, archiveCodexHandoff, generateCodexSessionPack, createBrowserBridgeSession, generateHandoffReview, updateHandoffReviewDecision, archiveHandoffReview } = useProject();
  const project = projectId ? findProjectById(projectId) : undefined;
  const isRealMode = projectBrainClientMode === "real";
  const liveBundles = useProjectHandoffBundlesData(projectId);
  const liveCodexTasks = useProjectCodexTasksData(projectId);
  const handoffs = useMemo(() => (project?.codexHandoffs ?? []).filter((handoff) => !handoff.archived), [project]);
  const [selectedId, setSelectedId] = useState(handoffs[0]?.id ?? "");
  const [reviewerNotes, setReviewerNotes] = useState("");
  const selected = handoffs.find((handoff) => handoff.id === selectedId) ?? handoffs[0];

  if (!project || !projectId) return <ProjectRouteFallback projectId={projectId} />;

  const repoGaps = (project.repositoryIntakes ?? [])
    .filter((intake) => intake.status !== "archived")
    .flatMap((intake) => intake.gaps.map((gap) => ({ ...gap, intakeTitle: intake.title })));
  const deliveryPackages = (project.repoDeliveryPackages ?? []).filter((item) => item.status !== "archived");
  const workPlans = (project.repoWorkPlans ?? []).filter((item) => item.status !== "archived");
  const snapshots = (project.repoStateSnapshots ?? []).filter((item) => item.status !== "archived");
  const selectedReview = selected ? (project.handoffReviews ?? []).find((review) => review.handoffId === selected.id && !review.archived) : undefined;
  const feedbackItems = (project.codexExecutionFeedback ?? []).filter((feedback) => !feedback.archived);
  const selectedFeedback = selected ? feedbackItems.find((feedback) => feedback.linkedHandoffId === selected.id) : undefined;
  const sessionPacks = (project.codexSessionPacks ?? []).filter((pack) => !pack.archived);
  const selectedSessionPack = selected ? sessionPacks.find((pack) => pack.linkedHandoffId === selected.id) : undefined;
  const moduleExplanation = getBuildLoopModuleExplanation("codex-handoffs");
  const selectedReviewApproved = selectedReview?.decision === "approved";
  const selectedQualityFactors = selected ? [
    {
      label: "Source scope",
      state: selected.sourceType && selected.source.id ? "ready" : "missing",
      detail: selected.sourceType && selected.source.id ? `${selected.sourceType} source is linked.` : "Link a delivery package, work plan, repo snapshot or repository gap.",
    },
    {
      label: "Allowed files",
      state: selected.allowedFiles.length ? "ready" : "missing",
      detail: selected.allowedFiles.length ? `${selected.allowedFiles.length} allowed file(s) constrain Codex.` : "Add allowed files so Codex has a clear edit boundary.",
    },
    {
      label: "Validation matrix",
      state: selected.validationMatrix.length ? "ready" : "missing",
      detail: selected.validationMatrix.length ? `${selected.validationMatrix.length} command(s) must be reported back.` : "Add exact validation commands before execution.",
    },
    {
      label: "Rollback plan",
      state: selected.rollbackPlan.length ? "ready" : "missing",
      detail: selected.rollbackPlan.length ? `${selected.rollbackPlan.length} rollback step(s) are included.` : "Add rollback notes for risky changes.",
    },
    {
      label: "Impact review",
      state: selectedReviewApproved ? "ready" : selectedReview ? "needs review" : "missing",
      detail: selectedReviewApproved ? "Impact review is approved." : selectedReview ? `Impact review decision is ${selectedReview.decision}.` : "Generate and approve impact review before running.",
    },
    {
      label: "Feedback path",
      state: selectedSessionPack ? "ready" : "missing",
      detail: selectedSessionPack ? "Session pack includes feedback template and validation plan." : "Create a session pack before running Codex.",
    },
  ] : [];

  const createHandoff = (sourceType: CodexHandoff["sourceType"], sourceId: string) => {
    const handoff = generateCodexHandoff(project.id, { sourceType, sourceId });
    if (handoff) {
      setSelectedId(handoff.id);
      showSuccess("Codex handoff generated");
    }
  };

  const copyHandoff = async (handoff: CodexHandoff | undefined = selected) => {
    if (!handoff) return;
    try {
      await navigator.clipboard?.writeText(handoff.promptText);
      showSuccess("Codex prompt copied");
    } catch {
      showSuccess("Prompt prepared; clipboard unavailable");
    }
  };

  const downloadHandoff = (handoff: CodexHandoff | undefined = selected) => {
    if (!handoff) return;
    downloadText(`${project.id}-${handoff.id}.md`, formatCodexHandoffMarkdown(handoff));
    showSuccess("Codex handoff downloaded");
  };

  const createSessionPack = () => {
    if (!selected) return;
    const pack = generateCodexSessionPack(project.id, selected.id);
    if (pack) showSuccess("Session pack created");
  };

  const copySessionPack = async () => {
    const pack = selectedSessionPack ?? (selected ? generateCodexSessionPack(project.id, selected.id) : undefined);
    if (!pack) return;
    await navigator.clipboard?.writeText(formatCodexSessionPackMarkdown(pack));
    showSuccess("Session pack copied");
  };

  const downloadSessionPack = () => {
    const pack = selectedSessionPack ?? (selected ? generateCodexSessionPack(project.id, selected.id) : undefined);
    if (!pack) return;
    downloadText(`${project.id}-${pack.id}.md`, formatCodexSessionPackMarkdown(pack));
    showSuccess("Session pack downloaded");
  };

  const downloadSessionBundle = () => {
    const pack = selectedSessionPack ?? (selected ? generateCodexSessionPack(project.id, selected.id) : undefined);
    if (!pack) return;
    downloadCodexSessionPackBundle(pack);
    showSuccess("Session pack files exported");
  };

  const downloadSessionZip = () => {
    const pack = selectedSessionPack ?? (selected ? generateCodexSessionPack(project.id, selected.id) : undefined);
    if (!pack) return;
    downloadCodexSessionPackZip(pack);
    showSuccess("Session pack ZIP downloaded");
  };

  const runViaBrowserBridge = () => {
    const pack = selectedSessionPack ?? (selected ? generateCodexSessionPack(project.id, selected.id) : undefined);
    if (!pack) return;
    const session = createBrowserBridgeSession(project.id, pack.id, "chatgpt");
    if (session) {
      showSuccess("Browser bridge prepared from handoff");
      navigate(`/projects/${project.id}/browser-bridge`);
    }
  };

  const archiveSelected = () => {
    if (!selected) return;
    archiveCodexHandoff(project.id, selected.id);
    setSelectedId("");
    showSuccess("Codex handoff archived");
  };

  const refreshImpactReview = () => {
    if (!selected) return;
    const review = generateHandoffReview(project.id, selected.id);
    if (review) {
      setReviewerNotes(review.reviewerNotes);
      showSuccess("Impact review generated");
    }
  };

  const copyImpactReview = async () => {
    if (!selectedReview) return;
    await navigator.clipboard?.writeText(formatHandoffReviewMarkdown(selectedReview));
    showSuccess("Impact review copied");
  };

  const downloadImpactReview = () => {
    if (!selectedReview) return;
    downloadText(`${project.id}-${selectedReview.id}.md`, formatHandoffReviewMarkdown(selectedReview));
    showSuccess("Impact review downloaded");
  };

  const decideReview = (decision: HandoffReviewDecision) => {
    if (!selectedReview) return;
    updateHandoffReviewDecision(project.id, selectedReview.id, decision, reviewerNotes);
    showSuccess(`Impact review marked ${decision}`);
  };

  const averageScore = handoffs.length ? Math.round(handoffs.reduce((sum, item) => sum + item.qualityScore.score, 0) / handoffs.length) : 0;

  const createLiveBackendHandoff = async () => {
    if (!projectId) return;
    const response = await realClient.runtimeV7.createHandoffBundle(projectId, {
      target: "codex-task",
      title: `Codex handoff for ${project.name}`,
      includeAcceptedTruth: true,
      includeProjectUpdates: true,
      includeOperatingLog: true,
      autoSelectContext: true,
      selectionIntent: "Prepare the next Codex implementation handoff from accepted truth, project updates and operating log.",
    });
    await liveBundles.reload();
    showSuccess(`Live backend handoff created: ${response.data.title}`);
  };

  const createLiveCodexTask = async (bundle: RealHandoffBundle) => {
    if (!projectId) return;
    const response = await realClient.runtimeV7.createCodexTaskFromHandoff(projectId, bundle.id, {
      goal: `Implement ${bundle.title}`,
      validationCommands: ["pnpm exec tsc --noEmit", "pnpm run lint", "pnpm run build", "pnpm run audit:all"],
      autoSelectContext: true,
      selectionIntent: bundle.title,
    });
    await liveBundles.reload();
    await liveCodexTasks.reload();
    showSuccess(`Live Codex task created: ${response.data.goal}`);
  };

  const copyLiveHandoff = async (bundle: RealHandoffBundle) => {
    await navigator.clipboard?.writeText(bundle.markdown);
    showSuccess("Live backend handoff copied");
  };

  const downloadLiveHandoff = (bundle: RealHandoffBundle) => {
    downloadText(`${project.id}-${bundle.id}.md`, bundle.markdown);
    showSuccess("Live backend handoff downloaded");
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Codex Handoffs"
        subtitle="Controlled build instructions with allowed files, forbidden changes, validation matrix, rollback, skill instructions and required report format."
        actions={
          <div className="flex flex-wrap justify-end gap-2">
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/execution-feedback`)}>
              <MessageCircleWarning size={14} className="mr-2" />Execution feedback
            </Button>
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/build-loop`)}>
              <Workflow size={14} className="mr-2" />View in Build Loop
            </Button>
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/repo-builder`)}>
              <PackageCheck size={14} className="mr-2" />Open Repo Builder
            </Button>
            {selected ? (
              <Button size="sm" variant="outline" onClick={() => copyHandoff()}>
                <ClipboardCopy size={14} className="mr-2" />Copy next Codex prompt
              </Button>
            ) : (
              <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/repo-builder`)}>
                <TerminalSquare size={14} className="mr-2" />Prepare handoff source
              </Button>
            )}
          </div>
        }
      />

      <BuildLoopActionRail
        projectId={project.id}
        activeStep="handoff"
        handoffCount={(isRealMode ? liveBundles.data?.length ?? 0 : handoffs.length)}
        sessionPackCount={sessionPacks.length}
        feedbackCount={feedbackItems.length}
        reviewCount={(project.handoffReviews ?? []).filter((review) => !review.archived).length}
        title="Prepare the next shippable Codex slice"
        description="Create the handoff, review the expected impact, package it for Codex, then bring the result back through Execution Feedback and Review Queue."
      />

      <section className="grid gap-3 md:grid-cols-5">
        <Card className="border-l-4 border-l-primary"><CardHeader className="pb-2"><CardDescription>Active handoffs</CardDescription></CardHeader><CardContent className="text-3xl font-semibold">{handoffs.length}</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Average quality</CardDescription></CardHeader><CardContent className="text-3xl font-semibold">{averageScore}%</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Warnings</CardDescription></CardHeader><CardContent className="text-3xl font-semibold">{handoffs.reduce((sum, item) => sum + item.warnings.length, 0)}</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Impact reviews</CardDescription></CardHeader><CardContent className="text-3xl font-semibold">{(project.handoffReviews ?? []).filter((review) => !review.archived).length}</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Feedback records</CardDescription></CardHeader><CardContent className="text-3xl font-semibold">{feedbackItems.length}</CardContent></Card>
      </section>

      <Card className="border-l-4 border-l-emerald-500">
        <CardHeader>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <CardTitle>Live backend handoff path</CardTitle>
              <CardDescription>
                Real-mode bridge for release proof: create persisted backend handoff bundles and Codex tasks from accepted truth, project updates and operating log.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant={isRealMode ? "default" : "outline"}>{isRealMode ? "Live data" : "Local planning"}</Badge>
              {isRealMode ? <Button size="sm" variant="outline" onClick={() => liveBundles.reload()}>Reload live bundles</Button> : null}
              {isRealMode ? <Button size="sm" onClick={createLiveBackendHandoff}>Create live handoff</Button> : null}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {!isRealMode ? (
            <div className="rounded-lg border border-dashed bg-muted/20 p-4 text-muted-foreground">
              Local planning mode keeps rich repo-builder handoffs in browser/project state. Switch `VITE_PROJECTBRAIN_CLIENT_MODE=real` to use persisted backend handoff bundles.
            </div>
          ) : liveBundles.isLoading ? (
            <div className="rounded-lg border bg-muted/20 p-4 text-muted-foreground">Loading live backend handoffs...</div>
          ) : liveBundles.error ? (
            <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-destructive">{liveBundles.error.message}</div>
          ) : (liveBundles.data ?? []).length ? (
            <div className="grid gap-3 lg:grid-cols-2">
              {(liveBundles.data ?? []).slice(0, 6).map((bundle) => (
                <div key={bundle.id} className="rounded-lg border bg-background p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">{bundle.title}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{liveBundleTargetLabel[bundle.target]} | {bundle.status} | {bundle.approvalState}</p>
                    </div>
                    <Badge>{bundle.qualityScore}%</Badge>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-xs text-muted-foreground">
                    <span>{bundle.sourceTruthItemIds.length} truth</span>
                    <span>{bundle.sourceProjectUpdateIds.length} updates</span>
                    <span>{bundle.sourceOperatingLogEntryIds.length} logs</span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => copyLiveHandoff(bundle)}><ClipboardCopy size={14} className="mr-2" />Copy</Button>
                    <Button size="sm" variant="outline" onClick={() => downloadLiveHandoff(bundle)}><Download size={14} className="mr-2" />Download</Button>
                    <Button size="sm" variant="outline" onClick={() => createLiveCodexTask(bundle)}><TerminalSquare size={14} className="mr-2" />Create Codex task</Button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed p-4 text-muted-foreground">
              No live backend handoff bundles yet. Create one after accepting review items or after generating project updates.
            </div>
          )}
          {isRealMode ? (
            <div className="flex flex-wrap gap-2">
              <Badge variant="outline">{liveBundles.data?.length ?? 0} live bundle(s)</Badge>
              <Badge variant="outline">{liveCodexTasks.data?.length ?? 0} live Codex task(s)</Badge>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card className="border-l-4 border-l-violet-500 bg-violet-50/40">
        <CardHeader>
          <CardTitle>{moduleExplanation.title}</CardTitle>
          <CardDescription>
            Use this when: {moduleExplanation.useWhen} Outputs: {moduleExplanation.outputs} Next step: {moduleExplanation.nextStep}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 md:grid-cols-4">
          {[
            ["Create handoff", handoffs.length ? "ready" : "next"],
            ["Review impact", (project.handoffReviews ?? []).some((review) => !review.archived) ? "ready" : "next"],
            [sessionPacks.length ? "Session pack ready" : "Prepare session pack", sessionPacks.length ? "ready" : "next"],
            ["Run in Codex", (project.handoffReviews ?? []).some((review) => !review.archived && review.decision === "approved") && sessionPacks.length ? "ready" : "blocked"],
            ["Add feedback", feedbackItems.length ? "ready" : "next"],
          ].map(([label, state]) => (
            <div key={label} className="rounded-lg border bg-background p-3 text-sm">
              <Badge variant={state === "ready" ? "secondary" : state === "blocked" ? "outline" : "default"}>{state}</Badge>
              <p className="mt-2 font-semibold">{label}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className="border-dashed bg-muted/20">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2"><ShieldCheck size={18} /> Handoff quality gate</CardTitle>
          <CardDescription>
            A handoff is ready for Codex only after source scope, impact review, validation commands, rollback and feedback capture are visible.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 md:grid-cols-5">
          {[
            ["1. Source", deliveryPackages.length || repoGaps.length || workPlans.length || snapshots.length ? "ready" : "needed"],
            ["2. Prompt", selected ? "ready" : "needed"],
            ["3. Impact review", selectedReview ? selectedReview.decision : "next"],
            ["4. Session pack", selectedSessionPack ? "ready" : "next"],
            ["5. Feedback", selectedFeedback ? "captured" : "after run"],
          ].map(([label, state]) => (
            <div key={label} className="rounded-lg border bg-background p-3 text-sm">
              <Badge variant={state === "ready" || state === "captured" || state === "approved" ? "secondary" : "outline"}>{state}</Badge>
              <p className="mt-2 font-semibold">{label}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className="border-l-4 border-l-emerald-500">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2"><ShieldCheck size={18} /> Production handoff preflight</CardTitle>
          <CardDescription>
            Before running Codex, confirm the selected handoff has a bounded task, approved or consciously-reviewed impact, runnable validation, rollback notes, a session pack and a feedback route.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 md:grid-cols-3 xl:grid-cols-6">
          {[
            ["Prompt", selected ? "ready" : "missing", selected?.title ?? "Select or generate a handoff."],
            ["Allowed files", selected?.allowedFiles.length ? "bounded" : "missing", selected ? `${selected.allowedFiles.length} file(s)` : "No selected handoff."],
            ["Impact review", selectedReviewApproved ? "approved" : selectedReview ? "reviewed" : "missing", selectedReview ? selectedReview.decision : "Generate review before execution."],
            ["Validation", selected?.validationMatrix.length ? "ready" : "missing", selected ? `${selected.validationMatrix.length} command(s)` : "No selected handoff."],
            ["Session pack", selectedSessionPack ? "ready" : "needed", selectedSessionPack ? selectedSessionPack.title : "Create pack before running."],
            ["Feedback route", selectedFeedback ? "captured" : "ready", selectedFeedback ? selectedFeedback.evidenceStatus : "Use Execution Feedback after the run."],
          ].map(([label, state, detail]) => (
            <div key={label} className="rounded-lg border bg-background p-3 text-sm">
              <Badge variant={state === "ready" || state === "bounded" || state === "approved" || state === "captured" ? "secondary" : "outline"}>{state}</Badge>
              <p className="mt-2 font-semibold">{label}</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{detail}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className="border-l-4 border-l-amber-500">
        <CardHeader>
          <CardTitle>Handoff trust checklist</CardTitle>
          <CardDescription>
            Quality score factors are source scope, allowed files, validation matrix, rollback plan, approved impact review and feedback path. The Handoff impact review is a simulated impact table - not a live git diff. Primary path: copy prompt, review impact, create the pack, then capture feedback. Download instructions/scripts ZIP and other exports stay secondary; Risk actions stay separated.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 md:grid-cols-3">
          {[
            ["Scope first", "Choose a delivery package, work plan, repo snapshot or repository gap before generating the prompt."],
            ["Review before running", "Generate and approve impact review before using the prompt in Codex."],
            ["Draft session pack warning", "Early packs can expose safeguards, but do not run Codex from an unapproved pack."],
          ].map(([label, detail]) => (
            <div key={label} className="rounded-md border bg-background p-3 text-sm">
              <p className="font-semibold">{label}</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{detail}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Sparkles size={18} /> Generate handoff</CardTitle>
          <CardDescription>Create a controlled Codex build instruction from a delivery package, work plan, repo state snapshot or repository gap.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 lg:grid-cols-2">
          {deliveryPackages.slice(0, 4).map((item) => (
            <button key={item.id} type="button" onClick={() => createHandoff("delivery-package", item.id)} className="rounded-lg border bg-background p-3 text-left transition hover:border-primary/50">
              <div className="flex items-start justify-between gap-2"><p className="font-semibold">{item.title}</p><Badge>delivery</Badge></div>
              <p className="mt-1 text-xs text-muted-foreground">{item.fileManifest.length} files - {item.validationCommands.length} validation commands</p>
            </button>
          ))}
          {workPlans.slice(0, 3).map((item) => (
            <button key={item.id} type="button" onClick={() => createHandoff("work-plan", item.id)} className="rounded-lg border bg-background p-3 text-left transition hover:border-primary/50">
              <div className="flex items-start justify-between gap-2"><p className="font-semibold">{item.title}</p><Badge variant="secondary">work plan</Badge></div>
              <p className="mt-1 text-xs text-muted-foreground">{item.roadmapItems.length} roadmap items - next {item.recommendedNextPackageId ?? "not set"}</p>
            </button>
          ))}
          {snapshots.slice(0, 2).map((item) => (
            <button key={item.id} type="button" onClick={() => createHandoff("repo-state-snapshot", item.id)} className="rounded-lg border bg-background p-3 text-left transition hover:border-primary/50">
              <div className="flex items-start justify-between gap-2"><p className="font-semibold">{item.title}</p><Badge variant="outline">repo state</Badge></div>
              <p className="mt-1 text-xs text-muted-foreground">{item.plannedFiles.length} files - {item.gaps.length} gaps</p>
            </button>
          ))}
          {repoGaps.slice(0, 6).map((gap) => (
            <button key={gap.id} type="button" onClick={() => createHandoff("repo-gap", gap.id)} className="rounded-lg border bg-background p-3 text-left transition hover:border-primary/50">
              <div className="flex items-start justify-between gap-2"><p className="font-semibold">{gap.title}</p><Badge variant={gap.severity === "blocking" ? "destructive" : "outline"}>{gap.severity}</Badge></div>
              <p className="mt-1 text-xs text-muted-foreground">{gap.intakeTitle} - imported evidence boundary</p>
            </button>
          ))}
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><TerminalSquare size={18} /> Existing handoffs</CardTitle>
            <CardDescription>Select the safest next Codex prompt.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {handoffs.length ? handoffs.map((handoff) => (
              <button key={handoff.id} type="button" onClick={() => setSelectedId(handoff.id)} className={`w-full rounded-lg border p-3 text-left transition hover:border-primary/50 ${selected?.id === handoff.id ? "border-primary" : "bg-background"}`}>
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold">{handoff.title}</p>
                  <Badge>{handoff.qualityScore.score}%</Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{handoff.sourceType} - {handoff.allowedFiles.length} files - {handoff.warnings.length} warnings</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {(project.handoffReviews ?? []).some((review) => review.handoffId === handoff.id && !review.archived) ? "impact review ready" : "no impact review"}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {feedbackItems.find((feedback) => feedback.linkedHandoffId === handoff.id)?.evidenceStatus ?? "no feedback"}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {sessionPacks.find((pack) => pack.linkedHandoffId === handoff.id) ? "session pack ready" : "no session pack"}
                </p>
                <p className="mt-1 text-xs font-medium text-primary">
                  Stage: {handoffStage(
                    handoff,
                    (project.handoffReviews ?? []).some((review) => review.handoffId === handoff.id && !review.archived),
                    feedbackItems.some((feedback) => feedback.linkedHandoffId === handoff.id),
                  )}
                </p>
              </button>
            )) : (
              <div className="space-y-3 rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                <p>No handoff yet. Create a delivery package in Repo Builder, then create a Codex handoff, review impact, run it in Codex, and add execution feedback.</p>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/repo-builder`)}>
                    Open Repo Builder
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/build-loop`)}>
                    View build-loop step
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {selected ? (
          <section className="space-y-4">
            <Card className={scoreClass(selected.qualityScore.score)}>
              <CardHeader>
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <CardTitle>{selected.title}</CardTitle>
                    <CardDescription>{selected.objective}</CardDescription>
                  </div>
                  <Badge className="w-fit">{selected.qualityScore.score}% - {selected.qualityScore.grade}</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex flex-wrap gap-2">
                  <Badge variant="outline">{selected.sourceType}</Badge>
                  {getSkillNames(selected.linkedSkillIds).slice(0, 8).map((name) => <Badge key={name} variant="secondary">{name}</Badge>)}
                </div>
                {selected.warnings.length ? (
                  <div className="rounded-lg border border-amber-300 bg-background p-3 text-amber-800">
                    <p className="font-semibold">Warnings</p>
                    <ul className="mt-2 list-disc space-y-1 pl-5">{selected.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
                  </div>
                ) : null}
                <Card className="bg-background/80">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">Quality score factors</CardTitle>
                    <CardDescription>
                      This explains why the handoff scores {selected.qualityScore.score}% and what to fix before using it as Codex input.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                    {selectedQualityFactors.map((factor) => (
                      <div key={factor.label} className="rounded-md border bg-background p-3">
                        <Badge variant={factor.state === "ready" ? "secondary" : factor.state === "missing" ? "destructive" : "outline"}>{factor.state}</Badge>
                        <p className="mt-2 text-sm font-semibold">{factor.label}</p>
                        <p className="mt-1 text-xs leading-5 text-muted-foreground">{factor.detail}</p>
                      </div>
                    ))}
                  </CardContent>
                </Card>
                {!selectedReviewApproved ? (
                  <div className="rounded-lg border border-amber-300 bg-amber-50/80 p-3 text-sm text-amber-900">
                    <p className="font-semibold">Draft session pack warning</p>
                    <p className="mt-1">
                      You can create a session pack early to inspect safeguards, but treat it as draft until the impact review is approved. Do not run Codex from an unapproved pack.
                    </p>
                  </div>
                ) : null}
                <ActionGroup
                  primary={
                    <>
                      <Button size="sm" onClick={() => copyHandoff(selected)} aria-label={`Copy Codex prompt for ${selected.title}`}>
                        <ClipboardCopy size={14} className="mr-2" />Copy prompt
                      </Button>
                      <Button size="sm" variant="outline" onClick={refreshImpactReview} aria-label={`${selectedReview ? "Refresh" : "Generate"} impact review for ${selected.title}`}>
                        <Table2 size={14} className="mr-2" />{selectedReview ? "Refresh impact review" : "Generate impact review"}
                      </Button>
                      <Button size="sm" variant="outline" onClick={createSessionPack} aria-label={`${selectedSessionPack ? "Refresh" : "Create"} session pack for ${selected.title}`}>
                        <PackageCheck size={14} className="mr-2" />{selectedSessionPack ? "Refresh session pack" : "Create session pack"}
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/execution-feedback`)} aria-label={`${selectedFeedback ? "Open" : "Add"} execution feedback for ${selected.title}`}>
                        <MessageCircleWarning size={14} className="mr-2" />{selectedFeedback ? "Open feedback" : "Add execution feedback"}
                      </Button>
                      <Button size="sm" variant="outline" onClick={runViaBrowserBridge} aria-label={`Run ${selected.title} through browser bridge`}>
                        <MessageSquareText size={14} className="mr-2" />Run via Browser Bridge
                      </Button>
                    </>
                  }
                  secondary={
                    <>
                      <Button size="sm" variant="outline" onClick={() => downloadHandoff(selected)} aria-label={`Download ${selected.title} markdown`}>
                        <Download size={14} className="mr-2" />Download markdown
                      </Button>
                      <Button size="sm" variant="outline" disabled={!selectedSessionPack} onClick={() => navigate(`/projects/${project.id}/session-packs`)} aria-label={`Open session pack for ${selected.title}`}>
                        <PackageCheck size={14} className="mr-2" />Open session pack
                      </Button>
                      <Button size="sm" variant="outline" onClick={copySessionPack} aria-label={`Copy session pack for ${selected.title}`}>
                        <ClipboardCopy size={14} className="mr-2" />Copy session pack
                      </Button>
                      <Button size="sm" variant="outline" onClick={downloadSessionPack} aria-label={`Download session pack markdown for ${selected.title}`}>
                        <Download size={14} className="mr-2" />Download session pack
                      </Button>
                      <Button size="sm" variant="outline" onClick={downloadSessionZip} aria-label={`Download instructions and scripts ZIP for ${selected.title}`}>
                        <FileArchive size={14} className="mr-2" />Download instructions/scripts ZIP
                      </Button>
                      <Button size="sm" variant="outline" onClick={downloadSessionBundle} aria-label={`Export session pack files for ${selected.title}`}>
                        <FileArchive size={14} className="mr-2" />Export session pack files
                      </Button>
                    </>
                  }
                  danger={
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button size="sm" variant="outline" aria-label={`Archive ${selected.title}`}>
                          <Archive size={14} className="mr-2" />Archive
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Archive this Codex handoff?</AlertDialogTitle>
                          <AlertDialogDescription>
                            The handoff will leave the active handoff list. Linked session packs, feedback and history remain available where they already exist.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Keep handoff</AlertDialogCancel>
                          <AlertDialogAction onClick={archiveSelected}>Archive handoff</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  }
                  note="Primary path: copy prompt, review impact, create the pack, then capture feedback. Exports are secondary proof and handoff artifacts."
                />
                <div className="rounded-lg border bg-background/80 p-3 text-sm text-muted-foreground">
                  A session pack is controlled input for a Codex build session, not a repository backup. Use Download ZIP for the controlled handoff package or Export session pack files to download the markdown handoff, JSON pack, manifests, validation plan, rollback plan, README and feedback template separately.
                </div>
                {selectedFeedback ? (
                  <div className="rounded-lg border bg-background p-3">
                    <p className="font-semibold">Feedback status: {selectedFeedback.evidenceStatus}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{selectedFeedback.outcome} - {selectedFeedback.changedFiles.length} claimed changed files - {selectedFeedback.validationResults.length} validation result(s)</p>
                    {selectedFeedback.warnings.length ? <p className="mt-2 text-xs text-amber-800">{selectedFeedback.warnings.slice(0, 2).join(" ")}</p> : null}
                  </div>
                ) : null}
              </CardContent>
            </Card>

            <Card className="border-l-4 border-l-violet-500">
              <CardHeader>
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <CardTitle className="flex items-center gap-2"><Table2 size={18} /> Handoff impact review</CardTitle>
                    <CardDescription>
                      This is a ProjectBrain-derived impact simulation, not a live git diff.
                    </CardDescription>
                  </div>
                  <Badge className="w-fit">{selectedReview ? selectedReview.decision : "review needed"}</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                {!selectedReview ? (
                  <div className="rounded-lg border border-dashed p-4 text-muted-foreground">
                    Generate impact review before execution to inspect simulated files, risk, validation coverage and rollback coverage.
                  </div>
                ) : (
                  <>
                    <div className="grid gap-3 md:grid-cols-4">
                      <div className="rounded-lg border bg-background p-3"><p className="text-xs text-muted-foreground">Highest risk</p><p className="text-xl font-semibold">{selectedReview.riskSummary.highestRisk}</p></div>
                      <div className="rounded-lg border bg-background p-3"><p className="text-xs text-muted-foreground">Validation</p><p className="text-xl font-semibold">{selectedReview.validationCoverage.coverageScore}%</p></div>
                      <div className="rounded-lg border bg-background p-3"><p className="text-xs text-muted-foreground">Rollback</p><p className="text-xl font-semibold">{selectedReview.rollbackCoverage.coverageScore}%</p></div>
                      <div className="rounded-lg border bg-background p-3"><p className="text-xs text-muted-foreground">Recommended</p><p className="text-xl font-semibold">{selectedReview.recommendedReviewDecision}</p></div>
                    </div>
                    {selectedReview.missingSafeguards.length ? (
                      <div className="rounded-lg border border-amber-300 bg-amber-50/70 p-3 text-amber-900">
                        <p className="font-semibold">Missing safeguards</p>
                        <ul className="mt-2 list-disc space-y-1 pl-5">{selectedReview.missingSafeguards.map((item) => <li key={item}>{item}</li>)}</ul>
                      </div>
                    ) : null}
                    <div className="rounded-lg border border-violet-300 bg-violet-50/70 p-3 text-violet-900">
                      <p className="font-semibold">Simulated impact table - not a live git diff</p>
                      <p className="mt-1">
                        These file impacts are derived from the handoff source and ProjectBrain state. Verify them against actual Codex output before accepting execution evidence.
                      </p>
                    </div>
                    <div className="grid gap-3 md:hidden" aria-label="Mobile impact review cards">
                      {selectedReview.simulatedFileImpacts.map((impact) => (
                        <div key={impact.path} className="rounded-lg border bg-background p-3 text-xs">
                          <div className="flex items-start justify-between gap-3">
                            <p className="min-w-0 break-all font-mono font-semibold text-foreground">{impact.path}</p>
                            <Badge variant={impact.riskLevel === "high" ? "destructive" : impact.riskLevel === "medium" ? "default" : "secondary"}>{impact.riskLevel}</Badge>
                          </div>
                          <div className="mt-3 grid grid-cols-2 gap-2 text-muted-foreground">
                            <div>
                              <p className="text-[11px] uppercase tracking-wide">Action</p>
                              <p className="text-foreground">{impact.action}</p>
                            </div>
                            <div>
                              <p className="text-[11px] uppercase tracking-wide">Confidence</p>
                              <p className="text-foreground">{impact.confidence}%</p>
                            </div>
                          </div>
                          <p className="mt-3 text-muted-foreground">{impact.expectedChangeSummary}</p>
                        </div>
                      ))}
                    </div>
                    <div className="hidden overflow-auto rounded-lg border md:block" aria-label="Desktop impact review table">
                      <table className="w-full min-w-[720px] text-left text-xs">
                        <thead className="bg-muted/60">
                          <tr>
                            <th className="p-2">File</th>
                            <th className="p-2">Action</th>
                            <th className="p-2">Risk</th>
                            <th className="p-2">Confidence</th>
                            <th className="p-2">Expected change</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selectedReview.simulatedFileImpacts.map((impact) => (
                            <tr key={impact.path} className="border-t">
                              <td className="p-2 font-mono">{impact.path}</td>
                              <td className="p-2">{impact.action}</td>
                              <td className="p-2"><Badge variant={impact.riskLevel === "high" ? "destructive" : impact.riskLevel === "medium" ? "default" : "secondary"}>{impact.riskLevel}</Badge></td>
                              <td className="p-2">{impact.confidence}%</td>
                              <td className="p-2">{impact.expectedChangeSummary}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <Textarea value={reviewerNotes || selectedReview.reviewerNotes} onChange={(event) => setReviewerNotes(event.target.value)} placeholder="Reviewer notes before execution..." className="min-h-24" />
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" onClick={copyImpactReview}><ClipboardCopy size={14} className="mr-2" />Copy review</Button>
                      <Button size="sm" variant="outline" onClick={downloadImpactReview}><Download size={14} className="mr-2" />Download review</Button>
                      <Button size="sm" variant="outline" onClick={() => decideReview("approved")}>Approve</Button>
                      <Button size="sm" variant="outline" onClick={() => decideReview("needs-changes")}>Needs changes</Button>
                      <Button size="sm" variant="outline" onClick={() => decideReview("rejected")}>Reject</Button>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button size="sm" variant="outline">
                            <Archive size={14} className="mr-2" />Archive review
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Archive this impact review?</AlertDialogTitle>
                            <AlertDialogDescription>
                              The impact review will leave the active review path for this handoff. Generate a new review if the handoff needs to be checked again.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Keep review</AlertDialogCancel>
                            <AlertDialogAction onClick={() => archiveHandoffReview(project.id, selectedReview.id)}>
                              Archive review
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>

            <div className="grid gap-4 lg:grid-cols-2">
              <Card><CardHeader><CardTitle className="text-sm">Allowed files</CardTitle></CardHeader><CardContent className="space-y-1 text-xs">{selected.allowedFiles.slice(0, 18).map((file) => <p key={file} className="font-mono">{file}</p>)}</CardContent></Card>
              <Card><CardHeader><CardTitle className="text-sm">Forbidden changes</CardTitle></CardHeader><CardContent className="space-y-1 text-xs">{selected.forbiddenFiles.slice(0, 10).map((file) => <p key={file}>{file}</p>)}</CardContent></Card>
              <Card><CardHeader><CardTitle className="flex items-center gap-2 text-sm"><ShieldCheck size={15} /> Validation matrix</CardTitle></CardHeader><CardContent className="space-y-1 text-xs">{selected.validationMatrix.map((item) => <p key={item.id}><code>{item.command}</code> - {item.source}</p>)}</CardContent></Card>
              <Card><CardHeader><CardTitle className="flex items-center gap-2 text-sm"><GitBranch size={15} /> Rollback</CardTitle></CardHeader><CardContent className="space-y-1 text-xs">{selected.rollbackPlan.map((item) => <p key={item}>- {item}</p>)}</CardContent></Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><FileCode2 size={18} /> Generated prompt</CardTitle>
                <CardDescription>The prompt is intentionally explicit: scope, safety, validation, rollback and report format are all included.</CardDescription>
              </CardHeader>
              <CardContent>
                <Textarea readOnly value={selected.promptText} className="min-h-[520px] font-mono text-xs" />
              </CardContent>
            </Card>
          </section>
        ) : null}
      </div>
    </div>
  );
};

export default CodexHandoffs;
