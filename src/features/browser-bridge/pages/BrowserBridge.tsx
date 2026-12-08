"use client";

import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Archive,
  ClipboardCopy,
  ExternalLink,
  FileJson2,
  MessageSquareText,
  PackageCheck,
  ShieldCheck,
  Sparkles,
  TerminalSquare,
  Workflow,
} from "lucide-react";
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
import { useProject } from "@/shared/contexts/ProjectContext";
import type { BrowserBridgePayload, BrowserBridgeSession, BrowserBridgeTarget } from "@/shared/lib/model";
import {
  browserBridgeSafetyCopy,
  formatBridgeInstructionsMarkdown,
  getBrowserBridgeTargetLabel,
  getBrowserBridgeTargetUrl,
  parseBrowserBridgeResponse,
} from "@/shared/lib/browserBridge";
import { downloadTextFile } from "@/shared/lib/downloads";
import { showError, showSuccess } from "@/utils/toast";

const statusVariant = (status: BrowserBridgeSession["status"]) =>
  status === "feedback-created" ? "secondary" :
  status === "response-pasted" || status === "opened" || status === "copied" ? "default" :
  status === "archived" ? "outline" :
  "outline";

const readBridgePayload = (session: BrowserBridgeSession): BrowserBridgePayload | undefined => {
  try {
    const parsed = JSON.parse(session.payloadJson) as Partial<BrowserBridgePayload>;
    if (
      !parsed ||
      typeof parsed !== "object" ||
      typeof parsed.title !== "string" ||
      typeof parsed.projectId !== "string" ||
      typeof parsed.linkedSessionPackId !== "string" ||
      !Array.isArray(parsed.safetyNotes) ||
      !Array.isArray(parsed.validationCommands)
    ) {
      return undefined;
    }
    return parsed as BrowserBridgePayload;
  } catch {
    return undefined;
  }
};

const copyText = async (text: string, successMessage: string) => {
  try {
    if (!navigator.clipboard?.writeText) {
      showError("Clipboard is unavailable. Use download or select the visible text manually.");
      return false;
    }
    await navigator.clipboard.writeText(text);
    showSuccess(successMessage);
    return true;
  } catch {
    showError("Clipboard copy failed. Use download or select the visible text manually.");
    return false;
  }
};

const BrowserBridge = () => {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const {
    findProjectById,
    createBrowserBridgeSession,
    updateBrowserBridgeSessionStatus,
    pasteBrowserBridgeResponse,
    createExecutionFeedbackFromBridge,
  } = useProject();
  const project = projectId ? findProjectById(projectId) : undefined;
  const packs = useMemo(() => (project?.codexSessionPacks ?? []).filter((pack) => !pack.archived), [project]);
  const sessions = useMemo(() => (project?.browserBridgeSessions ?? []).filter((session) => !session.archived), [project]);
  const feedback = useMemo(() => (project?.codexExecutionFeedback ?? []).filter((item) => !item.archived), [project]);
  const [selectedPackId, setSelectedPackId] = useState(packs[0]?.id ?? "");
  const [selectedSessionId, setSelectedSessionId] = useState(sessions[0]?.id ?? "");
  const [target, setTarget] = useState<BrowserBridgeTarget>("chatgpt");
  const [responseText, setResponseText] = useState("");

  if (!project || !projectId) return <ProjectRouteFallback projectId={projectId} />;

  const selectedSession = sessions.find((session) => session.id === selectedSessionId) ?? sessions[0];
  const selectedPack = packs.find((pack) => pack.id === selectedPackId) ?? packs[0];
  const selectedSessionPack = selectedSession ? packs.find((pack) => pack.id === selectedSession.linkedSessionPackId) : selectedPack;
  const parsedResponse = responseText.trim() ? parseBrowserBridgeResponse(responseText) : selectedSession?.responseText ? parseBrowserBridgeResponse(selectedSession.responseText) : undefined;
  const awaitingFeedback = sessions.filter((session) => session.status === "response-pasted" && !session.linkedFeedbackId).length;
  const feedbackAlreadyCreated = Boolean(selectedSession?.linkedFeedbackId);

  const prepareBridge = () => {
    const packId = selectedPack?.id ?? selectedPackId;
    if (!packId) return;
    const session = createBrowserBridgeSession(project.id, packId, target);
    if (session) {
      setSelectedSessionId(session.id);
      setResponseText("");
      showSuccess("Browser bridge prepared");
    }
  };

  const copyPrompt = async () => {
    if (!selectedSession) return;
    const copied = await copyText(selectedSession.promptText, "Browser bridge prompt copied");
    if (copied) updateBrowserBridgeSessionStatus(project.id, selectedSession.id, "copied");
  };

  const copyJson = async () => {
    if (!selectedSession) return;
    await copyText(selectedSession.payloadJson, "Browser bridge JSON copied");
  };

  const copyInstructions = async () => {
    if (!selectedSession) return;
    const payload = readBridgePayload(selectedSession);
    if (!payload) {
      showError("Browser bridge payload could not be read. Prepare a new bridge session.");
      return;
    }
    await copyText(formatBridgeInstructionsMarkdown(payload), "Browser bridge instructions copied");
  };

  const downloadInstructions = () => {
    if (!selectedSession) return;
    const payload = readBridgePayload(selectedSession);
    if (!payload) {
      showError("Browser bridge payload could not be read. Prepare a new bridge session.");
      return;
    }
    try {
      downloadTextFile(`${project.id}-${selectedSession.id}-browser-bridge.md`, formatBridgeInstructionsMarkdown(payload), "text/markdown;charset=utf-8");
      showSuccess("Browser bridge instructions downloaded");
    } catch {
      showError("Browser bridge instructions could not be downloaded.");
    }
  };

  const openTarget = () => {
    if (!selectedSession) return;
    const url = getBrowserBridgeTargetUrl(selectedSession.target);
    updateBrowserBridgeSessionStatus(project.id, selectedSession.id, "opened");
    if (!url) {
      showSuccess("Manual browser target marked opened");
      return;
    }
    const opened = window.open(url, "_blank", "noopener,noreferrer");
    if (opened) showSuccess(`${getBrowserBridgeTargetLabel(selectedSession.target)} opened`);
    else showError(`${getBrowserBridgeTargetLabel(selectedSession.target)} could not be opened. Open it manually and continue with copy/paste.`);
  };

  const pasteResponse = () => {
    if (!selectedSession || !responseText.trim()) return;
    if (selectedSession.linkedFeedbackId) {
      showError("Feedback already exists for this browser bridge session.");
      return;
    }
    const next = pasteBrowserBridgeResponse(project.id, selectedSession.id, responseText);
    if (next) {
      setSelectedSessionId(next.id);
      showSuccess("Browser response pasted");
    }
  };

  const createFeedback = () => {
    if (!selectedSession) return;
    if (selectedSession.linkedFeedbackId) {
      navigate(`/projects/${project.id}/execution-feedback`);
      return;
    }
    const feedbackItem = createExecutionFeedbackFromBridge(project.id, selectedSession.id, responseText);
    if (feedbackItem) {
      setResponseText("");
      showSuccess("Execution feedback draft created from browser bridge");
      navigate(`/projects/${project.id}/execution-feedback`);
    }
  };

  const archiveSession = () => {
    if (!selectedSession) return;
    updateBrowserBridgeSessionStatus(project.id, selectedSession.id, "archived");
    setSelectedSessionId("");
    showSuccess("Browser bridge session archived");
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Browser Bridge"
        subtitle="No API cost browser companion for ChatGPT/Codex: prepare a controlled session-pack prompt, run it in your own browser, paste the response back, then create review-gated execution feedback."
        actions={
          <div className="flex flex-wrap justify-end gap-2">
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/session-packs`)}>
              <PackageCheck size={14} className="mr-2" />Session Packs
            </Button>
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/execution-feedback`)}>
              <MessageSquareText size={14} className="mr-2" />Execution Feedback
            </Button>
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/build-loop`)}>
              <Workflow size={14} className="mr-2" />Build Loop
            </Button>
          </div>
        }
      />

      <Card className={`border-l-4 ${packs.length ? "border-l-primary bg-primary/5" : "border-l-amber-500 bg-amber-50/50"}`}>
        <CardContent className="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap gap-2">
              <Badge variant={packs.length ? "secondary" : "outline"}>{packs.length ? "Ready to prepare" : "Session pack required"}</Badge>
              <Badge variant="outline">{packs.length} pack(s)</Badge>
              <Badge variant="outline">{sessions.length} bridge session(s)</Badge>
            </div>
            <p className="mt-3 text-sm font-semibold">
              {packs.length ? "Prepare a browser bridge from the selected session pack." : "Create or open a Session Pack before using Browser Bridge."}
            </p>
            <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
              {packs.length
                ? "Copy a controlled prompt, run it manually in your browser, then paste the response back as review-gated execution evidence."
                : "Browser Bridge does not start from a blank prompt. It needs a controlled pack so scope, validation and feedback template travel together."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {packs.length ? (
              <Button size="sm" onClick={prepareBridge}>
                <Sparkles size={14} className="mr-2" />Prepare bridge
              </Button>
            ) : (
              <>
                <Button size="sm" onClick={() => navigate(`/projects/${project.id}/session-packs`)}>
                  <PackageCheck size={14} className="mr-2" />Open Session Packs
                </Button>
                <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/handoffs`)}>
                  Open Handoffs
                </Button>
              </>
            )}
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/build-loop`)}>
              <Workflow size={14} className="mr-2" />Build Loop
            </Button>
          </div>
        </CardContent>
      </Card>

      <BuildLoopActionRail
        projectId={project.id}
        activeStep="session-pack"
        handoffCount={(project.codexHandoffs ?? []).filter((handoff) => !handoff.archived).length}
        sessionPackCount={packs.length}
        executionCount={sessions.length}
        feedbackCount={feedback.length}
        reviewCount={awaitingFeedback}
        title="Manual browser execution stays review-gated"
        description="The bridge prepares prompts and parses pasted responses. It does not call AI APIs, scrape browser sessions or accept evidence automatically."
      />

      <Card className="border-l-4 border-l-emerald-500 bg-emerald-50/40">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><ShieldCheck size={18} /> Safety boundary</CardTitle>
          <CardDescription>No API cost, visible user control, no hidden automation, and no accepted truth without review.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 md:grid-cols-4">
          {browserBridgeSafetyCopy.map((item) => (
            <div key={item} className="rounded-lg border bg-background p-3 text-sm">{item}</div>
          ))}
        </CardContent>
      </Card>

      <section className="grid gap-3 md:grid-cols-4">
        <Card className="border-l-4 border-l-primary"><CardHeader className="pb-2"><CardDescription>Prepared sessions</CardDescription></CardHeader><CardContent className="text-3xl font-semibold">{sessions.length}</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Awaiting feedback</CardDescription></CardHeader><CardContent className="text-3xl font-semibold">{awaitingFeedback}</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Session packs</CardDescription></CardHeader><CardContent className="text-3xl font-semibold">{packs.length}</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Feedback records</CardDescription></CardHeader><CardContent className="text-3xl font-semibold">{feedback.length}</CardContent></Card>
      </section>

      <div className="grid gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
        <aside className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Prepare bridge</CardTitle>
              <CardDescription>Select a session pack and browser target.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {packs.length ? (
                <>
                  <label className="space-y-1 text-sm">
                    <span className="font-medium">Session pack</span>
                    <select value={selectedPack?.id ?? selectedPackId} onChange={(event) => setSelectedPackId(event.target.value)} className="h-10 w-full rounded-md border bg-background px-3 text-sm">
                      {packs.map((pack) => <option key={pack.id} value={pack.id}>{pack.title}</option>)}
                    </select>
                  </label>
                  <label className="space-y-1 text-sm">
                    <span className="font-medium">Target</span>
                    <select value={target} onChange={(event) => setTarget(event.target.value as BrowserBridgeTarget)} className="h-10 w-full rounded-md border bg-background px-3 text-sm">
                      <option value="chatgpt">ChatGPT</option>
                      <option value="codex-web">Codex web</option>
                      <option value="manual">Manual browser</option>
                    </select>
                  </label>
                  <Button className="w-full justify-start" onClick={prepareBridge}>
                    <Sparkles size={14} className="mr-2" />Prepare browser bridge
                  </Button>
                </>
              ) : (
                <div className="space-y-3 rounded-lg border border-dashed bg-muted/20 p-4 text-sm">
                  <p className="font-semibold">No session pack is ready yet</p>
                  <p className="text-muted-foreground">Browser Bridge starts from a controlled Session Pack so the browser prompt has scope, validation and a feedback template.</p>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/handoffs`)}>
                      Open Handoffs
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/session-packs`)}>
                      Open Session Packs
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/build-loop`)}>
                      Open Build Loop
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Bridge sessions</CardTitle>
              <CardDescription>{sessions.length} active browser session(s).</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {sessions.length ? sessions.map((session) => (
                <button key={session.id} type="button" onClick={() => {
                  setSelectedSessionId(session.id);
                  setResponseText(session.responseText ?? "");
                }} className={`w-full rounded-lg border p-3 text-left transition hover:border-primary/50 ${selectedSession?.id === session.id ? "border-primary" : "bg-background"}`}>
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold">{session.title}</p>
                    <Badge variant={statusVariant(session.status)}>{session.status}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{getBrowserBridgeTargetLabel(session.target)} - {session.linkedSessionPackId}</p>
                </button>
              )) : (
                <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                  No bridge sessions yet. Prepare one from an existing session pack.
                </div>
              )}
            </CardContent>
          </Card>
        </aside>

        {selectedSession ? (
          <section className="space-y-4">
            <Card className="border-l-4 border-l-primary bg-primary/5">
              <CardHeader>
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <CardTitle>{selectedSession.title}</CardTitle>
                    <CardDescription>
                      {getBrowserBridgeTargetLabel(selectedSession.target)} - {selectedSession.status} - linked to {selectedSessionPack?.title ?? selectedSession.linkedSessionPackId}
                    </CardDescription>
                  </div>
                  <Badge className="w-fit" variant={statusVariant(selectedSession.status)}>{selectedSession.status}</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={copyPrompt}><ClipboardCopy size={14} className="mr-2" />Copy browser prompt</Button>
                  <Button size="sm" variant="outline" onClick={openTarget}><ExternalLink size={14} className="mr-2" />Open {getBrowserBridgeTargetLabel(selectedSession.target)}</Button>
                  <Button size="sm" variant="outline" onClick={copyJson}><FileJson2 size={14} className="mr-2" />Copy JSON</Button>
                  <Button size="sm" variant="outline" onClick={copyInstructions}><ClipboardCopy size={14} className="mr-2" />Copy instructions</Button>
                  <Button size="sm" variant="outline" onClick={downloadInstructions}>Download instructions</Button>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button size="sm" variant="outline">
                        <Archive size={14} className="mr-2" />Archive
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Archive this browser bridge session?</AlertDialogTitle>
                        <AlertDialogDescription>
                          The session will leave the active Browser Bridge list. Existing execution feedback remains available in Execution Feedback.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Keep session</AlertDialogCancel>
                        <AlertDialogAction onClick={archiveSession}>Archive session</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
                <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-lg border bg-background p-4 text-xs">{selectedSession.promptText}</pre>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><MessageSquareText size={18} /> Paste browser response</CardTitle>
                <CardDescription>Paste the final ChatGPT/Codex browser response. ProjectBrain will parse it as draft execution evidence only.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <Textarea
                  value={responseText}
                  onChange={(event) => setResponseText(event.target.value)}
                  placeholder="Paste the final browser response here, including changed files, validation output, warnings, unresolved issues and what was not changed..."
                  className="min-h-[260px] font-mono text-xs"
                  disabled={feedbackAlreadyCreated}
                />
                {feedbackAlreadyCreated ? (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-950">
                    <p className="font-semibold">Feedback draft already exists</p>
                    <p className="mt-1">Continue in Execution Feedback to review, accept or convert the browser response.</p>
                    <Button size="sm" variant="outline" className="mt-3 bg-background" onClick={() => navigate(`/projects/${project.id}/execution-feedback`)}>
                      Open Execution Feedback
                    </Button>
                  </div>
                ) : null}
                {parsedResponse ? (
                  <div className="rounded-lg border bg-muted/20 p-3 text-sm">
                    <p className="font-semibold">Parsed response preview</p>
                    <p className="mt-1 text-muted-foreground">{parsedResponse.summary}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Badge variant="outline">suggested {parsedResponse.suggestedStatus}</Badge>
                      <Badge variant={parsedResponse.warnings.length ? "default" : "secondary"}>{parsedResponse.warnings.length} warning signal(s)</Badge>
                    </div>
                  </div>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" disabled={feedbackAlreadyCreated || !responseText.trim()} onClick={pasteResponse}>Paste response into bridge</Button>
                  <Button size="sm" variant="outline" disabled={!feedbackAlreadyCreated && !selectedSession.responseText?.trim() && !responseText.trim()} onClick={createFeedback}>
                    <TerminalSquare size={14} className="mr-2" />{feedbackAlreadyCreated ? "Open feedback draft" : "Create feedback draft"}
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Status timeline</CardTitle>
                <CardDescription>Auditable manual bridge state for this session.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {selectedSession.statusTimeline.map((event, index) => (
                  <div key={`${event.status}-${event.at}-${index}`} className="rounded-lg border bg-background p-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant={statusVariant(event.status)}>{event.status}</Badge>
                      <span className="text-xs text-muted-foreground">{new Date(event.at).toLocaleString()}</span>
                    </div>
                    <p className="mt-2 text-muted-foreground">{event.note}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          </section>
        ) : (
          <Card className="border-dashed">
            <CardHeader>
              <CardTitle>No bridge session selected</CardTitle>
              <CardDescription>Prepare a bridge session from a session pack to start the manual browser flow.</CardDescription>
            </CardHeader>
          </Card>
        )}
      </div>
    </div>
  );
};

export default BrowserBridge;
