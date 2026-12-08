"use client";

import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Archive, ClipboardCopy, Download, FileArchive, FileJson2, MessageSquareText, PackageCheck, ShieldCheck, TerminalSquare, Workflow } from "lucide-react";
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
import { ProjectRouteFallback } from "@/shared/components/ProjectRouteFallback";
import { ActionGroup } from "@/shared/components/ActionGroup";
import { BuildLoopActionRail } from "@/shared/components/BuildLoopActionRail";
import { useProject } from "@/shared/contexts/ProjectContext";
import type { CodexSessionPack, CodexSessionPackExportFormat } from "@/shared/lib/model";
import { formatCodexSessionPackJson, formatCodexSessionPackMarkdown } from "@/shared/lib/codexSessionPack";
import {
  buildCodexSessionPackFiles,
  downloadCodexSessionPackBundle,
  downloadCodexSessionPackZip,
  formatFeedbackTemplateMarkdown,
  formatImportableFeedbackTemplate,
  formatSessionPackReadme,
} from "@/shared/lib/codexSessionPackExport";
import { downloadTextFile } from "@/shared/lib/downloads";
import { showSuccess } from "@/utils/toast";
import { getPendingProjectReviewCount } from "@/shared/lib/buildLoopWalkthrough";

const packText = (pack: CodexSessionPack, format: CodexSessionPackExportFormat) =>
  format === "json" ? formatCodexSessionPackJson(pack) : formatCodexSessionPackMarkdown(pack);

const SessionPacks = () => {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { findProjectById, generateCodexSessionPack, archiveCodexSessionPack, createBrowserBridgeSession } = useProject();
  const project = projectId ? findProjectById(projectId) : undefined;
  const packs = useMemo(() => (project?.codexSessionPacks ?? []).filter((pack) => !pack.archived), [project]);
  const handoffs = useMemo(() => (project?.codexHandoffs ?? []).filter((handoff) => !handoff.archived), [project]);
  const [selectedId, setSelectedId] = useState(packs[0]?.id ?? "");
  const [lastDownloadedPackId, setLastDownloadedPackId] = useState("");

  if (!project || !projectId) return <ProjectRouteFallback projectId={projectId} />;

  const selected = packs.find((pack) => pack.id === selectedId) ?? packs[0];
  const selectedWasDownloaded = Boolean(selected && lastDownloadedPackId === selected.id);
  const handoffsWithoutPack = handoffs.filter((handoff) => !packs.some((pack) => pack.linkedHandoffId === handoff.id));
  const feedback = (project.codexExecutionFeedback ?? []).filter((item) => !item.archived);
  const reviews = (project.handoffReviews ?? []).filter((item) => !item.archived);

  const createPack = (handoffId: string) => {
    const pack = generateCodexSessionPack(project.id, handoffId);
    if (pack) {
      setSelectedId(pack.id);
      showSuccess("Codex session pack created");
    }
  };

  const copyPack = async (pack: CodexSessionPack, format: CodexSessionPackExportFormat) => {
    await navigator.clipboard?.writeText(packText(pack, format));
    showSuccess(format === "json" ? "Session pack JSON copied" : "Session pack markdown copied");
  };

  const downloadPack = (pack: CodexSessionPack, format: CodexSessionPackExportFormat) => {
    downloadTextFile(
      `${project.id}-${pack.id}.${format === "json" ? "json" : "md"}`,
      packText(pack, format),
      format === "json" ? "application/json;charset=utf-8" : "text/markdown;charset=utf-8",
    );
    showSuccess(format === "json" ? "Session pack JSON downloaded" : "Session pack markdown downloaded");
  };

  const downloadBundle = (pack: CodexSessionPack) => {
    downloadCodexSessionPackBundle(pack);
    showSuccess("Session bundle files downloaded");
  };

  const downloadZip = (pack: CodexSessionPack) => {
    downloadCodexSessionPackZip(pack);
    setLastDownloadedPackId(pack.id);
    showSuccess("Session pack ZIP downloaded: instructions and scripts only");
  };

  const copyFeedbackTemplate = async (pack: CodexSessionPack) => {
    await navigator.clipboard?.writeText(formatImportableFeedbackTemplate(pack));
    showSuccess("Importable feedback template copied");
  };

  const downloadFeedbackTemplate = (pack: CodexSessionPack) => {
    downloadTextFile(`${project.id}-${pack.id}-feedback-template.md`, formatFeedbackTemplateMarkdown(pack), "text/markdown;charset=utf-8");
    showSuccess("Feedback template downloaded");
  };

  const copyReadme = async (pack: CodexSessionPack) => {
    await navigator.clipboard?.writeText(formatSessionPackReadme(pack));
    showSuccess("Quick-start README copied");
  };

  const archiveSelected = () => {
    if (!selected) return;
    archiveCodexSessionPack(project.id, selected.id);
    setSelectedId("");
    showSuccess("Session pack archived");
  };

  const prepareBrowserBridge = () => {
    if (!selected) return;
    const session = createBrowserBridgeSession(project.id, selected.id, "chatgpt");
    if (session) {
      showSuccess("Browser bridge prepared");
      navigate(`/projects/${project.id}/browser-bridge`);
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Session Packs"
        subtitle="A session pack is controlled input for a Codex build session: handoff, impact review, skills, repo evidence, validation plan, rollback notes and feedback template in one package."
        actions={
          <div className="flex flex-wrap justify-end gap-2">
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/handoffs`)}>
              <TerminalSquare size={14} className="mr-2" />Codex Handoffs
            </Button>
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/build-loop`)}>
              <Workflow size={14} className="mr-2" />Build Loop
            </Button>
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/browser-bridge`)}>
              <MessageSquareText size={14} className="mr-2" />Browser Bridge
            </Button>
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/execution-feedback`)}>
              <PackageCheck size={14} className="mr-2" />Add feedback
            </Button>
          </div>
        }
      />

      <Card className={`border-l-4 ${packs.length ? "border-l-primary bg-primary/5" : "border-l-amber-500 bg-amber-50/50"}`}>
        <CardContent className="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap gap-2">
              <Badge variant={packs.length ? "secondary" : "outline"}>{packs.length ? "Pack ready" : "Next action"}</Badge>
              <Badge variant="outline">{handoffsWithoutPack.length} handoff(s) without pack</Badge>
            </div>
            <p className="mt-3 text-sm font-semibold">
              {packs.length ? "Run the selected session pack, then capture feedback." : "Create a Codex handoff before packaging a session."}
            </p>
            <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
              {packs.length
                ? "Download the instructions/scripts ZIP or use Browser Bridge, then import the final Codex response as review-gated feedback."
                : "Session Packs need a scoped handoff first. Go to Handoffs or Build Loop, create the controlled instruction, then return here to package it."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {packs.length ? (
              <>
                <Button size="sm" onClick={() => selected ? downloadZip(selected) : undefined} disabled={!selected}>
                  <FileArchive size={14} className="mr-2" />Download ZIP
                </Button>
                <Button size="sm" variant="outline" onClick={prepareBrowserBridge} disabled={!selected}>
                  <MessageSquareText size={14} className="mr-2" />Browser Bridge
                </Button>
              </>
            ) : (
              <>
                <Button size="sm" onClick={() => navigate(`/projects/${project.id}/handoffs`)}>
                  <TerminalSquare size={14} className="mr-2" />Open Handoffs
                </Button>
                <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/build-loop`)}>
                  <Workflow size={14} className="mr-2" />Build Loop
                </Button>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      <BuildLoopActionRail
        projectId={project.id}
        activeStep="session-pack"
        promptCount={handoffs.length ? 1 : 0}
        handoffCount={handoffs.length}
        sessionPackCount={packs.length}
        executionCount={selected ? 1 : 0}
        feedbackCount={feedback.length}
        reviewCount={getPendingProjectReviewCount(project) + reviews.filter((review) => review.decision === "pending").length}
        truthCount={feedback.filter((item) => item.evidenceStatus === "accepted").length}
        currentStateCount={feedback.some((item) => item.evidenceStatus === "accepted") ? 1 : 0}
        title="Session Pack is not the finish line"
        description="Download the controlled instructions/scripts ZIP, execute it, then import Codex feedback and review the evidence before project truth changes."
      />

      <section className="grid gap-3 md:grid-cols-4">
        <Card className="border-l-4 border-l-primary"><CardHeader className="pb-2"><CardDescription>Active packs</CardDescription></CardHeader><CardContent className="text-3xl font-semibold">{packs.length}</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Handoffs without pack</CardDescription></CardHeader><CardContent className="text-3xl font-semibold">{handoffsWithoutPack.length}</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Average quality</CardDescription></CardHeader><CardContent className="text-3xl font-semibold">{packs.length ? Math.round(packs.reduce((sum, pack) => sum + pack.qualityScore.score, 0) / packs.length) : 0}%</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Warnings</CardDescription></CardHeader><CardContent className="text-3xl font-semibold">{packs.reduce((sum, pack) => sum + pack.warnings.length, 0)}</CardContent></Card>
      </section>

      <Card className="border-dashed bg-muted/20">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2"><ShieldCheck size={18} /> Session pack execution path</CardTitle>
          <CardDescription>
            Use this path when the handoff is ready: create pack, download controlled instructions and templates, run in Codex, then import execution feedback. Session packs do not export the whole repository.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 md:grid-cols-5">
          {[
            ["1. Handoff", handoffs.length ? "ready" : "needed"],
            ["2. Pack", selected ? "ready" : "next"],
            ["3. ZIP/files", selected ? `${buildCodexSessionPackFiles(selected).length} files` : "waiting"],
            ["4. Codex run", selected?.validationPlan.requiredCommands.length ? "prepared" : "needs validation"],
            ["5. Feedback", "import after run"],
          ].map(([label, state]) => (
            <div key={label} className="rounded-lg border bg-background p-3 text-sm">
              <Badge variant={state === "ready" || state === "prepared" ? "secondary" : "outline"}>{state}</Badge>
              <p className="mt-2 font-semibold">{label}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className="border-dashed bg-muted/20">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><FileArchive size={18} /> Export boundary</CardTitle>
          <CardDescription>
            The ZIP action is intentionally limited: it downloads instructions/scripts only. It never includes source code, repository backups, build output or project data dumps. Recommended export: Download instructions/scripts ZIP. Secondary actions are copy/download variants for audit and inspection; Risk actions are separated from normal exports.
            Browser Bridge is the No API cost path for running the selected pack through your own ChatGPT/Codex browser session; ProjectBrain only prepares prompts and parses pasted responses.
          </CardDescription>
        </CardHeader>
      </Card>

      <Card className="border-l-4 border-l-emerald-500">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2"><ShieldCheck size={18} /> Operator preflight before Codex</CardTitle>
          <CardDescription>
            Use this as the production handoff check before downloading or running a session pack. It keeps the operator path explicit even when no one has read the surrounding documentation.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 md:grid-cols-4">
          {[
            ["Task", selected ? "ready" : "select pack", selected?.objective ?? "Select or create a pack first."],
            ["Scope", selected?.allowedFiles.length ? "bounded" : "missing", selected ? `${selected.allowedFiles.length} allowed file(s), ${selected.forbiddenChanges.length} forbidden rule(s).` : "No selected pack."],
            ["Validation", selected?.validationPlan.requiredCommands.length ? "ready" : "missing", selected ? `${selected.validationPlan.requiredCommands.length} required command(s).` : "No selected pack."],
            ["Feedback", selected?.feedbackTemplate.finalReportTemplate.trim() ? "ready" : "missing", "Execution Feedback is the only place where run output becomes reviewable evidence."],
          ].map(([label, state, detail]) => (
            <div key={label} className="rounded-lg border bg-background p-3 text-sm">
              <Badge variant={state === "ready" || state === "bounded" ? "secondary" : "outline"}>{state}</Badge>
              <p className="mt-2 font-semibold">{label}</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{detail}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      {handoffsWithoutPack.length ? (
        <Card className="border-l-4 border-l-amber-500 bg-amber-50/50">
          <CardHeader>
            <CardTitle>Create session pack</CardTitle>
            <CardDescription>Approved impact reviews improve quality, but a pack can still be created earlier to expose missing safeguards.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 lg:grid-cols-2">
            {handoffsWithoutPack.slice(0, 6).map((handoff) => (
              <button key={handoff.id} type="button" onClick={() => createPack(handoff.id)} className="rounded-lg border bg-background p-3 text-left transition hover:border-primary/50">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="font-semibold">{handoff.title}</p>
                  <Badge>{handoff.qualityScore.score}%</Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{handoff.sourceType} - {handoff.allowedFiles.length} files - {handoff.validationMatrix.length} validation commands</p>
              </button>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Existing packs</CardTitle>
            <CardDescription>Select the controlled Codex session input.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {packs.length ? packs.map((pack) => (
              <button key={pack.id} type="button" onClick={() => setSelectedId(pack.id)} className={`w-full rounded-lg border p-3 text-left transition hover:border-primary/50 ${selected?.id === pack.id ? "border-primary" : "bg-background"}`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="font-semibold">{pack.title}</p>
                  <Badge>{pack.qualityScore.score}%</Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{pack.validationPlan.requiredCommands.length} required validations - {pack.warnings.length} warnings</p>
              </button>
            )) : (
              <div className="space-y-3 rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                <p>No session packs yet. Create one from a Codex handoff before running the next build session.</p>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/handoffs`)}>
                    Create Codex handoff
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/build-loop`)}>
                    Return to Build Loop
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {selected ? (
          <section className="space-y-4">
            <Card className="border-l-4 border-l-primary bg-primary/5">
              <CardHeader>
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <CardTitle>{selected.title}</CardTitle>
                    <CardDescription>{selected.objective}</CardDescription>
                  </div>
                  <Badge className="w-fit">{selected.qualityScore.score}% - {selected.qualityScore.grade}</Badge>
                </div>
              </CardHeader>
                <CardContent className="space-y-4 text-sm">
                <div className="grid gap-3 md:grid-cols-4">
                  <div className="rounded-md border bg-background p-3"><p className="text-xs text-muted-foreground">Pack quality</p><p className="text-xl font-semibold">{selected.qualityScore.score}%</p></div>
                  <div className="rounded-md border bg-background p-3"><p className="text-xs text-muted-foreground">Validation plan complete</p><p className="text-xl font-semibold">{selected.validationPlan.requiredCommands.length ? "Yes" : "No"}</p></div>
                  <div className="rounded-md border bg-background p-3"><p className="text-xs text-muted-foreground">Feedback template complete</p><p className="text-xl font-semibold">{selected.feedbackTemplate.finalReportTemplate.trim() ? "Yes" : "No"}</p></div>
                  <div className="rounded-md border bg-background p-3"><p className="text-xs text-muted-foreground">Bundle files</p><p className="text-xl font-semibold">{buildCodexSessionPackFiles(selected).length}</p></div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge variant={selected.linkedHandoffReviewId ? "secondary" : "outline"}>{selected.linkedHandoffReviewId ? "review linked" : "review missing"}</Badge>
                  <Badge variant="outline">{selected.allowedFiles.length} allowed files</Badge>
                  <Badge variant="outline">{selected.expectedFileImpacts.length} expected impacts</Badge>
                  <Badge variant="outline">{selected.validationPlan.requiredCommands.length} required validations</Badge>
                </div>
                {selected.warnings.length ? (
                  <div className="rounded-lg border border-amber-300 bg-background p-3 text-amber-800">
                    <p className="font-semibold">Warnings</p>
                    <ul className="mt-2 list-disc space-y-1 pl-5">{selected.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
                  </div>
                ) : null}
                <ActionGroup
                  primary={
                    <>
                      <Button size="sm" onClick={() => downloadZip(selected)} aria-label={`Download ${selected.title} instructions and scripts ZIP`}>
                        <FileArchive size={14} className="mr-2" />Download instructions/scripts ZIP
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/execution-feedback?sessionPackId=${selected.id}`)} aria-label={`Add execution feedback for ${selected.title}`}>
                        <ShieldCheck size={14} className="mr-2" />Add feedback
                      </Button>
                      <Button size="sm" variant="outline" onClick={prepareBrowserBridge} aria-label={`Prepare browser bridge for ${selected.title}`}>
                        <MessageSquareText size={14} className="mr-2" />Prepare browser bridge
                      </Button>
                    </>
                  }
                  secondary={
                    <>
                      <Button size="sm" variant="outline" onClick={() => copyPack(selected, "markdown")} aria-label={`Copy ${selected.title} markdown`}>
                        <ClipboardCopy size={14} className="mr-2" />Copy markdown
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => downloadPack(selected, "markdown")} aria-label={`Download ${selected.title} markdown`}>
                        <Download size={14} className="mr-2" />Download markdown
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => copyPack(selected, "json")} aria-label={`Copy ${selected.title} JSON`}>
                        <FileJson2 size={14} className="mr-2" />Copy JSON
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => downloadPack(selected, "json")} aria-label={`Download ${selected.title} JSON`}>
                        <Download size={14} className="mr-2" />Download JSON
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => downloadBundle(selected)} aria-label={`Export ${selected.title} session pack files separately`}>
                        <FileArchive size={14} className="mr-2" />Export session pack files
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => copyFeedbackTemplate(selected)} aria-label={`Copy ${selected.title} feedback template`}>
                        <ClipboardCopy size={14} className="mr-2" />Copy feedback template
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => downloadFeedbackTemplate(selected)} aria-label={`Download ${selected.title} feedback template`}>
                        <Download size={14} className="mr-2" />Download feedback template
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => copyReadme(selected)} aria-label={`Copy ${selected.title} quick-start README`}>
                        <ClipboardCopy size={14} className="mr-2" />Copy quick-start README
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
                          <AlertDialogTitle>Archive this session pack?</AlertDialogTitle>
                          <AlertDialogDescription>
                            The pack will leave the active Session Packs list. Existing feedback and history stay available for review.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Keep pack</AlertDialogCancel>
                          <AlertDialogAction onClick={archiveSelected}>Archive pack</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  }
                  note="Recommended export: Download instructions/scripts ZIP. Alternate exports are for inspection, debugging or audit trails."
                />
                <Card className={`border-dashed ${selectedWasDownloaded ? "border-primary/40 bg-primary/5" : "bg-background"}`}>
                  <CardHeader className="pb-3">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                      <div>
                        <CardTitle className="flex items-center gap-2 text-base"><ShieldCheck size={17} /> Post-download next step</CardTitle>
                        <CardDescription>
                          After running this session pack in Codex, paste the final report back into Execution Feedback with this exact pack selected.
                        </CardDescription>
                      </div>
                      <Badge variant={selectedWasDownloaded ? "secondary" : "outline"}>
                        {selectedWasDownloaded ? "ZIP downloaded" : "waiting for run"}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="grid gap-3 md:grid-cols-3">
                    <div className="rounded-lg border bg-background p-3">
                      <p className="font-semibold">1. Run the pack</p>
                      <p className="mt-1 text-xs text-muted-foreground">Use the ZIP contents in Codex. The ZIP contains instructions and scripts only.</p>
                    </div>
                    <div className="rounded-lg border bg-background p-3">
                      <p className="font-semibold">2. Keep the report format</p>
                      <p className="mt-1 text-xs text-muted-foreground">Use `feedback-template.md` or the importable feedback template so validation output stays parseable.</p>
                    </div>
                    <div className="rounded-lg border bg-background p-3">
                      <p className="font-semibold">3. Import execution feedback</p>
                      <p className="mt-1 text-xs text-muted-foreground">Project truth only changes after feedback is imported and reviewed.</p>
                    </div>
                    <div className="md:col-span-3 flex flex-wrap gap-2">
                      <Button size="sm" onClick={() => navigate(`/projects/${project.id}/execution-feedback?sessionPackId=${selected.id}`)} aria-label={`Open Execution Feedback for ${selected.title}`}>
                        <ShieldCheck size={14} className="mr-2" />Open Execution Feedback for this pack
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => copyFeedbackTemplate(selected)} aria-label={`Copy importable feedback template for ${selected.title}`}>
                        <ClipboardCopy size={14} className="mr-2" />Copy importable feedback template
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => downloadFeedbackTemplate(selected)} aria-label={`Download feedback template for ${selected.title}`}>
                        <Download size={14} className="mr-2" />Download feedback template
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Bundle contents</CardTitle>
                <CardDescription>
                  ZIP export contains only the controlled handoff README, instructions, feedback template, validation script and metadata. It does not include source code, repository backups, build output or project data dumps.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-2 md:grid-cols-2">
                {buildCodexSessionPackFiles(selected).map((file) => (
                  <div key={file.filename} className="rounded-md border bg-background p-3 text-sm">
                    <p className="font-mono text-xs font-semibold">{file.filename}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{file.description}</p>
                  </div>
                ))}
              </CardContent>
            </Card>

            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader><CardTitle>Validation plan</CardTitle></CardHeader>
                <CardContent className="space-y-2 text-sm">
                  {selected.validationPlan.requiredCommands.map((command) => <p key={command}><code>{command}</code></p>)}
                </CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle>Feedback template</CardTitle></CardHeader>
                <CardContent>
                  <Textarea readOnly value={selected.feedbackTemplate.finalReportTemplate} className="min-h-64 font-mono text-xs" />
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader><CardTitle>Session pack markdown</CardTitle></CardHeader>
              <CardContent>
                <Textarea readOnly value={formatCodexSessionPackMarkdown(selected)} className="min-h-[520px] font-mono text-xs" />
              </CardContent>
            </Card>
          </section>
        ) : null}
      </div>
    </div>
  );
};

export default SessionPacks;
