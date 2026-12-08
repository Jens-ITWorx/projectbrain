"use client";

import { useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Archive, ClipboardCopy, Download, FileCode2, GitBranch, MessageSquareText, PackageCheck, RotateCcw, ShieldCheck, Sparkles, Table2, Workflow } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Textarea } from "@/components/ui";
import { PageHeader } from "@/components/ui/PageHeader";
import { BuildLoopActionRail } from "@/shared/components/BuildLoopActionRail";
import { ConfirmActionButton } from "@/shared/components/ConfirmActionButton";
import { ProjectRouteFallback } from "@/shared/components/ProjectRouteFallback";
import { useProject } from "@/shared/contexts/ProjectContext";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { realClient } from "@/shared/api/realClient";
import { useProjectCodexTasksData, useProjectReviewQueueData } from "@/shared/hooks/useProjectData";
import type { CodexExecutionFeedback, CodexExecutionEvidenceStatus } from "@/shared/lib/model";
import {
  compareFeedbackToHandoff,
  formatExecutionFeedbackMarkdown,
  parseCodexExecutionReport,
} from "@/shared/lib/codexExecutionFeedback";
import { formatCodexSessionPackMarkdown } from "@/shared/lib/codexSessionPack";
import { formatFeedbackTemplateMarkdown, formatImportableFeedbackTemplate } from "@/shared/lib/codexSessionPackExport";
import { downloadTextFile } from "@/shared/lib/downloads";
import { getBuildLoopModuleExplanation } from "@/shared/lib/buildLoopWalkthrough";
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

const statusVariant = (status: CodexExecutionEvidenceStatus) =>
  status === "accepted" ? "secondary" : status === "rejected" ? "destructive" : status === "needs-review" ? "default" : "outline";

const outcomeTone = (outcome: CodexExecutionFeedback["outcome"]) =>
  outcome === "success" ? "border-l-emerald-500 bg-emerald-50/50" :
  outcome === "failed" ? "border-l-red-500 bg-red-50/50" :
  outcome === "partial" ? "border-l-amber-500 bg-amber-50/50" :
  "border-l-slate-400 bg-muted/20";

const sampleReport = [
  "Summary: Codex completed the requested handoff and kept the work inside the intended scope.",
  "",
  "Changed files:",
  "- modified src/features/example/pages/Example.tsx - wired the reviewed flow",
  "- created docs/EXAMPLE_VALIDATION.md - recorded validation evidence",
  "",
  "Validation:",
  "- pnpm exec tsc --noEmit passed",
  "- pnpm run lint passed",
  "- pnpm run build passed",
  "",
  "Warnings or residual risks:",
  "- No warnings or residual risks reported.",
  "",
  "What was not changed:",
  "- No backend, Docker, database, Vite middleware, auth, uploads or AI calls.",
].join("\n");

const feedbackEvidenceExamples = [
  {
    label: "Good release evidence",
    tone: "Release-ready",
    detail: "Includes changed files, exact validation commands with passed output, residual risks and explicit not-changed scope.",
  },
  {
    label: "Needs reviewer follow-up",
    tone: "Needs review",
    detail: "Includes changed files but validation output is incomplete, warnings are vague or expected files do not match the handoff.",
  },
  {
    label: "Not enough evidence",
    tone: "Do not close",
    detail: "Only says the task is done, with no commands, no output snippets, no changed file list and no boundary on what was not changed.",
  },
];

const releaseBlockingEvidenceFields = [
  "Changed files with action and scope.",
  "Exact validation commands and pass/fail result.",
  "Output summary for each validation command.",
  "Warnings, residual risks or explicit none.",
  "What was intentionally not changed.",
];

const ExecutionFeedback = () => {
  const { projectId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const isRealMode = projectBrainClientMode === "real";
  const liveCodexTasks = useProjectCodexTasksData(projectId);
  const liveReviewQueue = useProjectReviewQueueData(projectId);
  const {
    findProjectById,
    saveCodexExecutionFeedback,
    updateCodexExecutionFeedbackStatus,
    archiveCodexExecutionFeedback,
    createFollowUpHandoffFromFeedback,
    createExecutionFeedbackFromBridge,
  } = useProject();
  const project = projectId ? findProjectById(projectId) : undefined;
  const handoffs = useMemo(() => (project?.codexHandoffs ?? []).filter((handoff) => !handoff.archived), [project]);
  const sessionPacks = useMemo(() => (project?.codexSessionPacks ?? []).filter((pack) => !pack.archived), [project]);
  const feedbackItems = useMemo(() => (project?.codexExecutionFeedback ?? []).filter((feedback) => !feedback.archived), [project]);
  const initialSessionPackId = searchParams.get("sessionPackId") ?? "";
  const initialBridgeSessionId = searchParams.get("bridgeSessionId") ?? "";
  const initialCodexTaskId = searchParams.get("codexTaskId") ?? "";
  const initialFeedbackId = searchParams.get("feedbackId") ?? "";
  const initialEvidenceStatus = searchParams.get("evidenceStatus") as CodexExecutionEvidenceStatus | null;
  const openedFromReleaseEvidenceLane = Boolean(initialFeedbackId || initialEvidenceStatus || searchParams.get("intent") === "capture");
  const initialSessionPack = sessionPacks.find((pack) => pack.id === initialSessionPackId);
  const initialFeedback =
    feedbackItems.find((feedback) => feedback.id === initialFeedbackId) ??
    feedbackItems.find((feedback) => initialEvidenceStatus && feedback.evidenceStatus === initialEvidenceStatus);
  const [selectedHandoffId, setSelectedHandoffId] = useState(handoffs[0]?.id ?? "");
  const [selectedSessionPackId, setSelectedSessionPackId] = useState(initialSessionPack?.id ?? "");
  const [selectedBridgeSessionId, setSelectedBridgeSessionId] = useState(initialBridgeSessionId);
  const [selectedLiveCodexTaskId, setSelectedLiveCodexTaskId] = useState(initialCodexTaskId);
  const [lastLiveImportMessage, setLastLiveImportMessage] = useState("");
  const [selectedFeedbackId, setSelectedFeedbackId] = useState(initialFeedback?.id ?? feedbackItems[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [rawReport, setRawReport] = useState("");
  const [notes, setNotes] = useState("");
  const [showParsedDetails, setShowParsedDetails] = useState(false);

  if (!project || !projectId) return <ProjectRouteFallback projectId={projectId} />;

  const selectedSessionPack = sessionPacks.find((pack) => pack.id === selectedSessionPackId);
  const bridgeSessions = (project.browserBridgeSessions ?? []).filter((session) => !session.archived);
  const selectedBridgeSession = bridgeSessions.find((session) => session.id === selectedBridgeSessionId) ?? bridgeSessions.find((session) => session.responseText && !session.linkedFeedbackId);
  const selectedHandoff = selectedSessionPack
    ? handoffs.find((handoff) => handoff.id === selectedSessionPack.linkedHandoffId) ?? handoffs.find((handoff) => handoff.id === selectedHandoffId)
    : handoffs.find((handoff) => handoff.id === selectedHandoffId);
  const selectedReview = selectedHandoff ? (project.handoffReviews ?? []).find((review) => review.handoffId === selectedHandoff.id && !review.archived) : undefined;
  const selectedFeedback = feedbackItems.find((feedback) => feedback.id === selectedFeedbackId) ?? feedbackItems[0];
  const liveTaskOptions = liveCodexTasks.data ?? [];
  const selectedLiveTask = liveTaskOptions.find((task) => task.id === selectedLiveCodexTaskId) ?? liveTaskOptions[0];
  const parsedPreview = rawReport.trim() ? parseCodexExecutionReport(rawReport, project, selectedHandoff) : undefined;
  const previewChangedFiles = parsedPreview?.changedFiles ?? [];
  const previewValidationResults = parsedPreview?.validationResults ?? [];
  const previewWarnings = parsedPreview?.warnings ?? [];
  const previewUnresolvedIssues = parsedPreview?.unresolvedIssues ?? [];
  const previewFollowUps = parsedPreview?.followUps ?? [];
  const comparison = selectedFeedback
    ? compareFeedbackToHandoff(project, selectedFeedback, project.codexHandoffs?.find((handoff) => handoff.id === selectedFeedback.linkedHandoffId), project.handoffReviews?.find((review) => review.id === selectedFeedback.linkedHandoffReviewId))
    : undefined;
  const moduleExplanation = getBuildLoopModuleExplanation("execution-feedback");

  const saveFeedback = () => {
    const feedback = saveCodexExecutionFeedback(project.id, {
      title,
      rawReport,
      linkedHandoffId: selectedHandoff?.id,
      linkedHandoffReviewId: selectedSessionPack?.linkedHandoffReviewId ?? selectedReview?.id,
      linkedDeliveryPackageId: selectedSessionPack?.linkedDeliveryPackageId ?? selectedHandoff?.linkedDeliveryPackageId,
      linkedWorkPlanId: selectedSessionPack?.linkedWorkPlanId ?? selectedHandoff?.linkedWorkPlanId,
      linkedRepoStateSnapshotId: selectedSessionPack?.linkedRepoStateSnapshotId ?? selectedHandoff?.linkedRepoStateSnapshotId,
      notes,
    });
    if (feedback) {
      setSelectedFeedbackId(feedback.id);
      setRawReport("");
      setTitle("");
      setShowParsedDetails(false);
      showSuccess("Execution feedback saved");
    }
  };

  const importLiveCodexOutput = async () => {
    if (!projectId || !selectedLiveTask || !rawReport.trim()) return;
    const summary = title.trim() || parsedPreview?.summary || rawReport.split("\n").find((line) => line.trim())?.trim() || "Codex execution feedback import";
    const response = await realClient.runtimeV7.importCodexOutput(projectId, selectedLiveTask.id, {
      summary,
      outputText: rawReport,
      sourceRun: selectedLiveTask.id,
    });
    await liveCodexTasks.reload();
    await liveReviewQueue.reload();
    setLastLiveImportMessage(response.data.mutation.message);
    setShowParsedDetails(false);
    showSuccess(response.data.mutation.message);
  };

  const parseFeedbackPreview = () => {
    if (!parsedPreview) return;
    setShowParsedDetails(true);
    showSuccess(`Parsed ${previewChangedFiles.length} file(s), ${previewValidationResults.length} validation result(s)`);
  };

  const setEvidenceStatus = (status: CodexExecutionEvidenceStatus) => {
    if (!selectedFeedback) return;
    updateCodexExecutionFeedbackStatus(project.id, selectedFeedback.id, status, notes || selectedFeedback.notes);
    showSuccess(`Execution feedback marked ${status}`);
  };

  const copyFeedback = async () => {
    if (!selectedFeedback) return;
    await navigator.clipboard?.writeText(formatExecutionFeedbackMarkdown(selectedFeedback));
    showSuccess("Execution feedback copied");
  };

  const downloadFeedback = () => {
    if (!selectedFeedback) return;
    downloadText(`${project.id}-${selectedFeedback.id}.md`, formatExecutionFeedbackMarkdown(selectedFeedback));
    showSuccess("Execution feedback downloaded");
  };

  const copySessionPackTemplate = async () => {
    if (!selectedSessionPack) return;
    await navigator.clipboard?.writeText([
      formatCodexSessionPackMarkdown(selectedSessionPack),
      "",
      "# Feedback template",
      formatFeedbackTemplateMarkdown(selectedSessionPack),
    ].join("\n"));
    showSuccess("Session pack feedback template copied");
  };

  const downloadSessionPackTemplate = () => {
    if (!selectedSessionPack) return;
    downloadTextFile(`${project.id}-${selectedSessionPack.id}-feedback-template.md`, formatFeedbackTemplateMarkdown(selectedSessionPack), "text/markdown;charset=utf-8");
    showSuccess("Session pack feedback template downloaded");
  };

  const insertSessionPackTemplate = () => {
    if (!selectedSessionPack) return;
    setRawReport(formatImportableFeedbackTemplate(selectedSessionPack));
    setShowParsedDetails(false);
    showSuccess("Feedback template inserted");
  };

  const importBridgeResponse = () => {
    if (!selectedBridgeSession) return;
    const feedback = createExecutionFeedbackFromBridge(project.id, selectedBridgeSession.id);
    if (feedback) {
      setSelectedFeedbackId(feedback.id);
      setSelectedBridgeSessionId(selectedBridgeSession.id);
      showSuccess("Browser bridge response imported as needs-review feedback");
    }
  };

  const createFollowUp = () => {
    if (!selectedFeedback) return;
    const handoff = createFollowUpHandoffFromFeedback(project.id, selectedFeedback.id);
    if (handoff) {
      showSuccess("Follow-up handoff created");
      navigate(`/projects/${project.id}/handoffs`);
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Execution Feedback"
        subtitle="Pasted Codex reports are user-provided execution evidence. Compare them with expected handoff impact and close the build loop without pretending it is live git truth."
        actions={
          <div className="flex flex-wrap justify-end gap-2">
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/handoffs`)}>
              <GitBranch size={14} className="mr-2" />Open Handoffs
            </Button>
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/build-loop`)}>
              <Workflow size={14} className="mr-2" />Return to Build Loop
            </Button>
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/browser-bridge`)}>
              <MessageSquareText size={14} className="mr-2" />Browser Bridge
            </Button>
            <Button size="sm" variant="outline" onClick={() => {
              setRawReport(sampleReport);
              setShowParsedDetails(false);
            }}>
              <Sparkles size={14} className="mr-2" />Load sample
            </Button>
          </div>
        }
      />

      {openedFromReleaseEvidenceLane ? (
        <Card className="border-l-4 border-l-emerald-500 bg-emerald-500/5">
          <CardHeader>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">Opened from Release Evidence Lane</Badge>
              <Badge variant="outline">
                {initialEvidenceStatus ? `${initialEvidenceStatus} evidence context` : "Execution feedback capture context"}
              </Badge>
            </div>
            <CardTitle className="mt-3 flex items-center gap-2">
              <ShieldCheck size={18} /> Execution evidence context
            </CardTitle>
            <CardDescription>
              This page opened from the release evidence lane so you can inspect or capture Codex execution evidence before using it as release proof.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : null}

      <BuildLoopActionRail
        projectId={project.id}
        activeStep="execution-feedback"
        handoffCount={handoffs.length}
        sessionPackCount={sessionPacks.length}
        feedbackCount={isRealMode ? liveCodexTasks.data?.filter((task) => task.status === "imported").length ?? feedbackItems.length : feedbackItems.length}
        reviewCount={isRealMode ? liveReviewQueue.data?.length ?? 0 : feedbackItems.filter((feedback) => feedback.evidenceStatus === "needs-review" || feedback.evidenceStatus === "draft").length}
        title="Bring Codex output back into ProjectBrain"
        description="Paste or import the final Codex report here, then send the resulting evidence to Review Queue before it becomes accepted project state."
      />

      <Card className="border-l-4 border-l-violet-500">
        <CardHeader>
          <CardTitle>Execution evidence boundary</CardTitle>
          <CardDescription>
            Pasted Codex reports are user-provided execution evidence. Accepted feedback updates ProjectBrain-derived repo state, not live git truth or live filesystem truth.
          </CardDescription>
        </CardHeader>
      </Card>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
        <Card>
          <CardHeader>
            <CardTitle>Evidence examples</CardTitle>
            <CardDescription>
              Use these examples before saving feedback. Good evidence lets a reviewer close a build loop without guessing what Codex actually changed.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 md:grid-cols-3">
            {feedbackEvidenceExamples.map((example) => (
              <div key={example.label} className="rounded-lg border bg-background p-3 text-sm">
                <Badge variant={example.tone === "Release-ready" ? "secondary" : example.tone === "Do not close" ? "destructive" : "outline"}>{example.tone}</Badge>
                <p className="mt-3 font-semibold">{example.label}</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">{example.detail}</p>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="border-l-4 border-l-amber-500">
          <CardHeader>
            <CardTitle>Release-blocking fields</CardTitle>
            <CardDescription>
              Missing fields should keep evidence in draft or needs-review until the operator adds proof.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {releaseBlockingEvidenceFields.map((field) => (
              <div key={field} className="flex gap-2 rounded-md border bg-background p-2">
                <ShieldCheck size={15} className="mt-0.5 shrink-0 text-amber-600" />
                <span>{field}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card className="border-l-4 border-l-violet-500 bg-violet-50/40">
        <CardHeader>
          <CardTitle>{moduleExplanation.title}</CardTitle>
          <CardDescription>
            Use this when: {moduleExplanation.useWhen} Outputs: {moduleExplanation.outputs} Next step: {moduleExplanation.nextStep}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 md:grid-cols-4">
          {[
            ["Paste Codex report", rawReport.trim() || feedbackItems.length ? "ready" : "next"],
            ["Record validation", parsedPreview?.validationResults?.length || selectedFeedback?.validationResults.length ? "ready" : "next"],
            ["Derive repo state", selectedFeedback ? "ready" : "blocked"],
            ["Create follow-up handoff", selectedFeedback?.followUps.length ? "next" : "ready"],
          ].map(([label, state]) => (
            <div key={label} className="rounded-lg border bg-background p-3 text-sm">
              <Badge variant={state === "ready" ? "secondary" : state === "blocked" ? "outline" : "default"}>{state}</Badge>
              <p className="mt-2 font-semibold">{label}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className="border-l-4 border-l-emerald-500">
        <CardHeader>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <CardTitle>Live backend Codex output import</CardTitle>
              <CardDescription>
                Real-mode bridge: attach pasted Codex output to a persisted backend Codex task and send it to Review Queue before it can become project truth.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant={isRealMode ? "default" : "outline"}>{isRealMode ? "Live data" : "Local evidence"}</Badge>
              {isRealMode ? <Button size="sm" variant="outline" onClick={() => liveCodexTasks.reload()}>Reload tasks</Button> : null}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {!isRealMode ? (
            <div className="rounded-lg border border-dashed bg-muted/20 p-4 text-muted-foreground">
              Local mode saves parsed feedback to project-state. Switch `VITE_PROJECTBRAIN_CLIENT_MODE=real` to import output through backend Codex tasks.
            </div>
          ) : liveCodexTasks.isLoading ? (
            <div className="rounded-lg border bg-muted/20 p-4 text-muted-foreground">Loading live backend Codex tasks...</div>
          ) : liveCodexTasks.error ? (
            <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-destructive">{liveCodexTasks.error.message}</div>
          ) : liveTaskOptions.length ? (
            <>
              <label className="space-y-1 text-sm">
                <span className="font-medium">Live backend Codex task</span>
                <select
                  value={selectedLiveTask?.id ?? ""}
                  onChange={(event) => setSelectedLiveCodexTaskId(event.target.value)}
                  className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                >
                  {liveTaskOptions.map((task) => (
                    <option key={task.id} value={task.id}>{task.goal} ({task.status})</option>
                  ))}
                </select>
              </label>
              {selectedLiveTask ? (
                <div className="grid gap-2 rounded-lg border bg-muted/20 p-3 text-xs text-muted-foreground md:grid-cols-4">
                  <span>Status: <span className="text-foreground">{selectedLiveTask.status}</span></span>
                  <span>Approval: <span className="text-foreground">{selectedLiveTask.approvalState}</span></span>
                  <span>Context: <span className="text-foreground">{selectedLiveTask.contextPackId ?? "auto"}</span></span>
                  <span>Validations: <span className="text-foreground">{selectedLiveTask.validationCommands.length}</span></span>
                </div>
              ) : null}
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" disabled={!rawReport.trim() || !selectedLiveTask} onClick={importLiveCodexOutput}>
                  Import to backend Review Queue
                </Button>
                <Badge variant="outline">{liveCodexTasks.data?.length ?? 0} live task(s)</Badge>
                <Badge variant="outline">{liveReviewQueue.data?.length ?? 0} review item(s)</Badge>
              </div>
              {lastLiveImportMessage ? (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-emerald-800">
                  {lastLiveImportMessage}
                </div>
              ) : null}
            </>
          ) : (
            <div className="rounded-lg border border-dashed p-4 text-muted-foreground">
              No backend Codex tasks yet. Create one from the Live backend handoff path before importing execution output.
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="border-l-4 border-l-cyan-500 bg-cyan-50/40">
        <CardHeader>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2"><MessageSquareText size={18} /> Import from browser bridge</CardTitle>
              <CardDescription>
                Import a pasted ChatGPT/Codex browser response as draft evidence. No API cost, uses your browser session, and review is still required before acceptance.
              </CardDescription>
            </div>
            <Badge className="w-fit" variant="secondary">{bridgeSessions.length} bridge session(s)</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {bridgeSessions.length ? (
            <>
              <label className="space-y-1">
                <span className="font-medium">Browser bridge session</span>
                <select
                  value={selectedBridgeSession?.id ?? selectedBridgeSessionId}
                  onChange={(event) => setSelectedBridgeSessionId(event.target.value)}
                  className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                >
                  {bridgeSessions.map((session) => (
                    <option key={session.id} value={session.id}>{session.title} ({session.status})</option>
                  ))}
                </select>
              </label>
              {selectedBridgeSession ? (
                <div className="rounded-lg border bg-background p-3">
                  <div className="flex flex-wrap gap-2">
                    <Badge>{selectedBridgeSession.target}</Badge>
                    <Badge variant="outline">{selectedBridgeSession.status}</Badge>
                    <Badge variant={selectedBridgeSession.linkedFeedbackId ? "secondary" : "outline"}>
                      {selectedBridgeSession.linkedFeedbackId ? "feedback created" : "feedback not created"}
                    </Badge>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {selectedBridgeSession.responseText ? selectedBridgeSession.responseText.slice(0, 220) : "No pasted response yet. Open Browser Bridge to paste the browser answer first."}
                  </p>
                </div>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button size="sm" disabled={!selectedBridgeSession?.responseText || Boolean(selectedBridgeSession.linkedFeedbackId)} onClick={importBridgeResponse}>
                  Import as needs-review feedback
                </Button>
                <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/browser-bridge`)}>
                  Open Browser Bridge
                </Button>
              </div>
            </>
          ) : (
            <div className="rounded-lg border border-dashed bg-background p-4 text-muted-foreground">
              No browser bridge sessions yet. Prepare one from a session pack, run it manually in ChatGPT/Codex, then paste the response back here.
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
        <section className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><FileCode2 size={18} /> Intake Codex report</CardTitle>
              <CardDescription>Paste the final Codex report, changed files and validation output after a build round.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 md:grid-cols-2">
                <label className="space-y-1 text-sm">
                  <span className="font-medium">Title</span>
                  <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="V103 implementation feedback" className="h-10 w-full rounded-md border bg-background px-3 text-sm" />
                </label>
                <label className="space-y-1 text-sm">
                  <span className="font-medium">Linked handoff</span>
                  <select value={selectedHandoffId} onChange={(event) => setSelectedHandoffId(event.target.value)} className="h-10 w-full rounded-md border bg-background px-3 text-sm">
                    <option value="">No handoff link</option>
                    {handoffs.map((handoff) => <option key={handoff.id} value={handoff.id}>{handoff.title}</option>)}
                  </select>
                </label>
              </div>
              <label className="space-y-1 text-sm">
                <span className="font-medium">Linked session pack</span>
                <select
                  value={selectedSessionPackId}
                  onChange={(event) => {
                    const packId = event.target.value;
                    setSelectedSessionPackId(packId);
                    const pack = sessionPacks.find((item) => item.id === packId);
                    if (pack) setSelectedHandoffId(pack.linkedHandoffId);
                  }}
                  className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                >
                  <option value="">No session pack link</option>
                  {sessionPacks.map((pack) => <option key={pack.id} value={pack.id}>{pack.title}</option>)}
                </select>
              </label>
              {selectedSessionPack ? (
                <Card className="border-l-4 border-l-emerald-500 bg-emerald-50/40">
                  <CardHeader className="pb-2">
                    <CardTitle className="flex items-center gap-2 text-base"><PackageCheck size={16} /> Session pack feedback boundary</CardTitle>
                    <CardDescription>Use this template after running the exact session pack in Codex.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm">
                    <div className="flex flex-wrap gap-2">
                      <Badge>{selectedSessionPack.qualityScore.score}% pack</Badge>
                      <Badge variant="outline">{selectedSessionPack.validationPlan.requiredCommands.length} validations</Badge>
                      <Badge variant={selectedSessionPack.warnings.length ? "destructive" : "secondary"}>{selectedSessionPack.warnings.length} warnings</Badge>
                    </div>
                    <pre className="max-h-44 overflow-auto whitespace-pre-wrap rounded-md border bg-background p-3 text-xs text-muted-foreground">{formatFeedbackTemplateMarkdown(selectedSessionPack)}</pre>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" onClick={insertSessionPackTemplate}>Use this feedback template</Button>
                      <Button size="sm" variant="outline" onClick={copySessionPackTemplate}><ClipboardCopy size={14} className="mr-2" />Copy template</Button>
                      <Button size="sm" variant="outline" onClick={downloadSessionPackTemplate}><Download size={14} className="mr-2" />Download template</Button>
                      <Button size="sm" variant="outline" onClick={insertSessionPackTemplate}>Insert template into report field</Button>
                      <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/session-packs`)}>Open Session Packs</Button>
                    </div>
                  </CardContent>
                </Card>
              ) : null}
              {selectedHandoff ? (
                <div className="rounded-lg border bg-muted/20 p-3 text-sm">
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="outline">{selectedHandoff.sourceType}</Badge>
                    <Badge variant={selectedReview?.decision === "approved" ? "secondary" : "default"}>{selectedReview ? `review ${selectedReview.decision}` : "no impact review"}</Badge>
                    <Badge variant="outline">{selectedHandoff.allowedFiles.length} expected files</Badge>
                    <Badge variant="outline">{selectedHandoff.validationMatrix.length} validation commands</Badge>
                  </div>
                </div>
              ) : null}
              <Textarea
                value={rawReport}
                onChange={(event) => {
                  setRawReport(event.target.value);
                  setShowParsedDetails(false);
                }}
                placeholder={selectedSessionPack ? "Paste Codex report generated from this session pack, including changed files, validation output, warnings and not-changed notes..." : "Paste Codex final report, changed files, validation output, warnings and not-changed notes..."}
                className="min-h-[300px] font-mono text-xs"
              />
              <Textarea value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Reviewer notes for this evidence..." className="min-h-20" />
              <div className="flex flex-wrap gap-2">
                <Button size="sm" disabled={!rawReport.trim()} onClick={saveFeedback}>Save feedback</Button>
                <Button size="sm" variant="outline" disabled={!rawReport.trim()} onClick={parseFeedbackPreview}>Parse feedback</Button>
              </div>
            </CardContent>
          </Card>

          {parsedPreview ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Table2 size={18} /> Parsed preview</CardTitle>
                <CardDescription>
                  Heuristic parse before saving. Use Parse feedback to inspect extracted files, validation, risks and follow-ups.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 md:grid-cols-4">
                  <div className="rounded-lg border bg-background p-3"><p className="text-xs text-muted-foreground">Outcome</p><p className="text-xl font-semibold">{parsedPreview.outcome}</p></div>
                  <div className="rounded-lg border bg-background p-3"><p className="text-xs text-muted-foreground">Changed files</p><p className="text-xl font-semibold">{previewChangedFiles.length}</p></div>
                  <div className="rounded-lg border bg-background p-3"><p className="text-xs text-muted-foreground">Validation</p><p className="text-xl font-semibold">{previewValidationResults.length}</p></div>
                  <div className="rounded-lg border bg-background p-3"><p className="text-xs text-muted-foreground">Completeness</p><p className="text-xl font-semibold">{parsedPreview.completenessScore}%</p></div>
                </div>
                {showParsedDetails ? (
                  <div className="grid gap-3 lg:grid-cols-2">
                    <div className="rounded-lg border bg-background p-3">
                      <p className="font-semibold">Extracted file impact</p>
                      {previewChangedFiles.length ? (
                        <ul className="mt-2 space-y-2 text-xs">
                          {previewChangedFiles.slice(0, 8).map((file) => (
                            <li key={file.path} className="rounded-md border bg-muted/20 p-2">
                              <code>{file.path}</code>
                              <p className="mt-1 text-muted-foreground">{file.action} - {file.riskLevel} risk - expected {file.matchesExpectedImpact ? "yes" : "no"}</p>
                            </li>
                          ))}
                        </ul>
                      ) : <p className="mt-2 text-sm text-muted-foreground">No changed files were detected. Add a Changed files section before saving if this was a code handoff.</p>}
                    </div>
                    <div className="rounded-lg border bg-background p-3">
                      <p className="font-semibold">Validation evidence</p>
                      {previewValidationResults.length ? (
                        <ul className="mt-2 space-y-2 text-xs">
                          {previewValidationResults.slice(0, 8).map((item) => (
                            <li key={item.command} className="rounded-md border bg-muted/20 p-2">
                              <div className="flex items-start justify-between gap-2">
                                <code>{item.command}</code>
                                <Badge variant={item.status === "failed" ? "destructive" : item.status === "passed" ? "secondary" : "outline"}>{item.status}</Badge>
                              </div>
                              <p className="mt-1 text-muted-foreground">{item.outputSnippet}</p>
                            </li>
                          ))}
                        </ul>
                      ) : <p className="mt-2 text-sm text-muted-foreground">No validation commands were detected. Add the exact commands and results before accepting evidence.</p>}
                    </div>
                    <div className="rounded-lg border bg-background p-3">
                      <p className="font-semibold">Warnings and unresolved items</p>
                      {[...previewWarnings, ...previewUnresolvedIssues].length ? (
                        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                          {[...previewWarnings, ...previewUnresolvedIssues].slice(0, 8).map((item) => <li key={item}>{item}</li>)}
                        </ul>
                      ) : <p className="mt-2 text-sm text-muted-foreground">No warnings or unresolved issues were detected.</p>}
                    </div>
                    <div className="rounded-lg border bg-background p-3">
                      <p className="font-semibold">Suggested follow-ups</p>
                      {previewFollowUps.length ? (
                        <ul className="mt-2 space-y-2 text-sm">
                          {previewFollowUps.slice(0, 6).map((item) => (
                            <li key={item.id} className="rounded-md border bg-muted/20 p-2">
                              <p className="font-medium">{item.title}</p>
                              <p className="mt-1 text-xs text-muted-foreground">{item.suggestedAction}</p>
                            </li>
                          ))}
                        </ul>
                      ) : <p className="mt-2 text-sm text-muted-foreground">No follow-up handoff is suggested from this preview.</p>}
                    </div>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ) : null}
        </section>

        <aside className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Saved feedback</CardTitle>
              <CardDescription>{feedbackItems.length} active feedback record(s).</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {feedbackItems.length ? feedbackItems.map((feedback) => (
                <button key={feedback.id} type="button" onClick={() => setSelectedFeedbackId(feedback.id)} className={`w-full rounded-lg border p-3 text-left transition hover:border-primary/50 ${selectedFeedback?.id === feedback.id ? "border-primary" : "bg-background"}`}>
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold">{feedback.title}</p>
                    <Badge variant={statusVariant(feedback.evidenceStatus)}>{feedback.evidenceStatus}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{feedback.outcome} - {feedback.changedFiles.length} files - {feedback.validationResults.length} validations</p>
                </button>
              )) : (
                <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                  No execution feedback captured yet. Paste the Codex final report after running an approved handoff; ProjectBrain will treat it as user-provided execution evidence and derive follow-up gaps.
                </div>
              )}
            </CardContent>
          </Card>
        </aside>
      </div>

      {selectedFeedback ? (
        <section className="space-y-4">
          <Card className={`border-l-4 ${outcomeTone(selectedFeedback.outcome)}`}>
            <CardHeader>
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <CardTitle>{selectedFeedback.title}</CardTitle>
                  <CardDescription>{selectedFeedback.summary}</CardDescription>
                </div>
                <Badge className="w-fit" variant={statusVariant(selectedFeedback.evidenceStatus)}>{selectedFeedback.evidenceStatus}</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="grid gap-3 md:grid-cols-5">
                <div className="rounded-lg border bg-background p-3"><p className="text-xs text-muted-foreground">Outcome</p><p className="text-xl font-semibold">{selectedFeedback.outcome}</p></div>
                <div className="rounded-lg border bg-background p-3"><p className="text-xs text-muted-foreground">Completeness</p><p className="text-xl font-semibold">{selectedFeedback.completenessScore}%</p></div>
                <div className="rounded-lg border bg-background p-3"><p className="text-xs text-muted-foreground">Files</p><p className="text-xl font-semibold">{selectedFeedback.changedFiles.length}</p></div>
                <div className="rounded-lg border bg-background p-3"><p className="text-xs text-muted-foreground">Validation</p><p className="text-xl font-semibold">{selectedFeedback.validationResults.length}</p></div>
                <div className="rounded-lg border bg-background p-3"><p className="text-xs text-muted-foreground">Follow-ups</p><p className="text-xl font-semibold">{selectedFeedback.followUps.length}</p></div>
              </div>
              {comparison?.unresolvedSafeguards.length ? (
                <div className="rounded-lg border border-amber-300 bg-background p-3 text-amber-800">
                  <p className="font-semibold">Mismatch warnings</p>
                  <ul className="mt-2 list-disc space-y-1 pl-5">{comparison.unresolvedSafeguards.map((item) => <li key={item}>{item}</li>)}</ul>
                </div>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={copyFeedback}><ClipboardCopy size={14} className="mr-2" />Copy markdown</Button>
                <Button size="sm" variant="outline" onClick={downloadFeedback}><Download size={14} className="mr-2" />Download</Button>
                <Button size="sm" variant="outline" onClick={() => setEvidenceStatus("accepted")}><ShieldCheck size={14} className="mr-2" />Accept evidence</Button>
                <Button size="sm" variant="outline" onClick={() => setEvidenceStatus("needs-review")}>Needs review</Button>
                <Button size="sm" variant="outline" onClick={() => setEvidenceStatus("rejected")}>Reject</Button>
                <Button size="sm" variant="outline" disabled={!selectedFeedback.followUps.length} onClick={createFollowUp}><RotateCcw size={14} className="mr-2" />Create follow-up handoff</Button>
                <ConfirmActionButton
                  title="Archive this execution feedback?"
                  description="The feedback will leave the active feedback list. Accepted project truth and history remain available where they already exist."
                  confirmLabel="Archive feedback"
                  cancelLabel="Keep feedback"
                  onConfirm={() => archiveCodexExecutionFeedback(project.id, selectedFeedback.id)}
                  buttonProps={{ size: "sm", variant: "outline" }}
                >
                  <Archive size={14} className="mr-2" />Archive
                </ConfirmActionButton>
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>Claimed changed files</CardTitle></CardHeader>
              <CardContent className="overflow-auto">
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead className="bg-muted/60"><tr><th className="p-2">Path</th><th className="p-2">Action</th><th className="p-2">Risk</th><th className="p-2">Expected</th></tr></thead>
                  <tbody>{selectedFeedback.changedFiles.map((file) => (
                    <tr key={file.path} className="border-t"><td className="p-2 font-mono">{file.path}</td><td className="p-2">{file.action}</td><td className="p-2"><Badge variant={file.riskLevel === "high" ? "destructive" : "outline"}>{file.riskLevel}</Badge></td><td className="p-2">{file.matchesExpectedImpact ? "yes" : "no"}</td></tr>
                  ))}</tbody>
                </table>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Validation results</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-sm">
                {selectedFeedback.validationResults.map((item) => (
                  <div key={item.command} className="rounded-lg border bg-background p-3">
                    <div className="flex items-start justify-between gap-2"><code className="text-xs">{item.command}</code><Badge variant={item.status === "failed" ? "destructive" : item.status === "passed" ? "secondary" : "outline"}>{item.status}</Badge></div>
                    <p className="mt-2 text-xs text-muted-foreground">{item.outputSnippet}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Follow-ups</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-sm">
                {selectedFeedback.followUps.length ? selectedFeedback.followUps.map((item) => (
                  <div key={item.id} className="rounded-lg border bg-background p-3">
                    <p className="font-semibold">{item.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{item.reason}</p>
                    <p className="mt-2 text-xs">{item.suggestedAction}</p>
                  </div>
                )) : <p className="text-muted-foreground">No follow-ups derived.</p>}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Raw evidence</CardTitle></CardHeader>
              <CardContent><pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-md border bg-muted/30 p-3 text-xs">{selectedFeedback.rawReport}</pre></CardContent>
            </Card>
          </div>
        </section>
      ) : null}
    </div>
  );
};

export default ExecutionFeedback;
