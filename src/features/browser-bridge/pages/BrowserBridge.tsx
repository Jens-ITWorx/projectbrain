"use client";

import { valueLabel } from "@/shared/lib/valueLabels";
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
      showError("Het klembord is niet beschikbaar. Download de tekst of selecteer die zelf.");
      return false;
    }
    await navigator.clipboard.writeText(text);
    showSuccess(successMessage);
    return true;
  } catch {
    showError("Kopiëren is mislukt. Download de tekst of selecteer die zelf.");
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
      showError("De browsersessie kon niet worden gelezen. Bereid een nieuwe voor.");
      return;
    }
    await copyText(formatBridgeInstructionsMarkdown(payload), "Browser bridge instructions copied");
  };

  const downloadInstructions = () => {
    if (!selectedSession) return;
    const payload = readBridgePayload(selectedSession);
    if (!payload) {
      showError("De browsersessie kon niet worden gelezen. Bereid een nieuwe voor.");
      return;
    }
    try {
      downloadTextFile(`${project.id}-${selectedSession.id}-browser-bridge.md`, formatBridgeInstructionsMarkdown(payload), "text/markdown;charset=utf-8");
      showSuccess("Instructies gedownload");
    } catch {
      showError("De instructies konden niet worden gedownload.");
    }
  };

  const openTarget = () => {
    if (!selectedSession) return;
    const url = getBrowserBridgeTargetUrl(selectedSession.target);
    updateBrowserBridgeSessionStatus(project.id, selectedSession.id, "opened");
    if (!url) {
      showSuccess("Gemarkeerd als geopend");
      return;
    }
    const opened = window.open(url, "_blank", "noopener,noreferrer");
    if (opened) showSuccess(`${getBrowserBridgeTargetLabel(selectedSession.target)} geopend`);
    else showError(`${getBrowserBridgeTargetLabel(selectedSession.target)} kon niet worden geopend. Open het zelf en ga verder met kopiëren en plakken.`);
  };

  const pasteResponse = () => {
    if (!selectedSession || !responseText.trim()) return;
    if (selectedSession.linkedFeedbackId) {
      showError("Voor deze browsersessie bestaat al feedback.");
      return;
    }
    const next = pasteBrowserBridgeResponse(project.id, selectedSession.id, responseText);
    if (next) {
      setSelectedSessionId(next.id);
      showSuccess("Antwoord toegevoegd");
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
      showSuccess("Feedbackconcept gemaakt uit het browserantwoord");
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
        title="Browserkoppeling"
        subtitle="Werk met ChatGPT of Codex in je eigen browser, zonder API-kosten: bereid een prompt voor, voer die uit, plak het antwoord terug en laat het beoordelen."
        actions={
          <div className="flex flex-wrap gap-2 sm:justify-end">
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/session-packs`)}>
              <PackageCheck size={14} className="mr-2" />Session Packs
            </Button>
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/execution-feedback`)}>
              <MessageSquareText size={14} className="mr-2" />Execution Feedback
            </Button>
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/build-loop`)}>
              <Workflow size={14} className="mr-2" />Uitvoeringscyclus
            </Button>
          </div>
        }
      />

      <Card className={packs.length ? undefined : "bg-warning/10"}>
        <CardContent className="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap gap-2">
              <Badge variant={packs.length ? "secondary" : "outline"}>{packs.length ? "Klaar om voor te bereiden" : "Sessiepakket nodig"}</Badge>
              <Badge variant="outline">{packs.length} {packs.length === 1 ? "pakket" : "pakketten"}</Badge>
              <Badge variant="outline">{sessions.length} {sessions.length === 1 ? "browsersessie" : "browsersessies"}</Badge>
            </div>
            <p className="mt-3 text-sm font-semibold">
              {packs.length ? "Bereid een browsersessie voor met het gekozen sessiepakket." : "Maak of open eerst een sessiepakket."}
            </p>
            <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
              {packs.length
                ? "Kopieer de prompt, voer die zelf uit in je browser en plak het antwoord terug. Het telt pas als bewijs na beoordeling."
                : "Browserkoppeling vertrekt niet van een lege prompt. Het pakket houdt reikwijdte, controles en feedbacksjabloon samen."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {packs.length ? (
              <Button size="sm" onClick={prepareBridge}>
                <Sparkles size={14} className="mr-2" />Browsersessie voorbereiden
              </Button>
            ) : (
              <>
                <Button size="sm" onClick={() => navigate(`/projects/${project.id}/session-packs`)}>
                  <PackageCheck size={14} className="mr-2" />Sessiepakketten openen
                </Button>
                <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/handoffs`)}>
                  Overdrachten openen
                </Button>
              </>
            )}
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/build-loop`)}>
              <Workflow size={14} className="mr-2" />Uitvoeringscyclus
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
        title="Wat je zelf in de browser uitvoert, wordt altijd beoordeeld"
        description="ProjectBrain bereidt prompts voor en leest geplakte antwoorden. Het roept geen AI-API's aan, leest je browser niet uit en aanvaardt nooit zelf bewijs."
      />

      <Card className="">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><ShieldCheck size={18} /> Veiligheidsgrens</CardTitle>
          <CardDescription>Geen API-kosten, jij houdt de controle, geen verborgen automatisering en niets aanvaard zonder beoordeling.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 md:grid-cols-4">
          {browserBridgeSafetyCopy.map((item) => (
            <div key={item} className="pb-tile p-3 text-sm">{item}</div>
          ))}
        </CardContent>
      </Card>

      <section className="grid gap-3 md:grid-cols-4">
        <Card className=""><CardHeader className="pb-2"><CardDescription>Voorbereide sessies</CardDescription></CardHeader><CardContent className="text-3xl font-semibold">{sessions.length}</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Wacht op feedback</CardDescription></CardHeader><CardContent className="text-3xl font-semibold">{awaitingFeedback}</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Sessiepakketten</CardDescription></CardHeader><CardContent className="text-3xl font-semibold">{packs.length}</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Feedbackitems</CardDescription></CardHeader><CardContent className="text-3xl font-semibold">{feedback.length}</CardContent></Card>
      </section>

      <div className="grid gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
        <aside className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Browsersessie voorbereiden</CardTitle>
              <CardDescription>Kies een sessiepakket en een browserdoel.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {packs.length ? (
                <>
                  <label className="space-y-1 text-sm">
                    <span className="font-medium">Sessiepakket</span>
                    <select value={selectedPack?.id ?? selectedPackId} onChange={(event) => setSelectedPackId(event.target.value)} className="h-10 w-full rounded-md border bg-background px-3 text-sm">
                      {packs.map((pack) => <option key={pack.id} value={pack.id}>{pack.title}</option>)}
                    </select>
                  </label>
                  <label className="space-y-1 text-sm">
                    <span className="font-medium">Doel</span>
                    <select value={target} onChange={(event) => setTarget(event.target.value as BrowserBridgeTarget)} className="h-10 w-full rounded-md border bg-background px-3 text-sm">
                      <option value="chatgpt">ChatGPT</option>
                      <option value="codex-web">Codex web</option>
                      <option value="manual">Andere browser</option>
                    </select>
                  </label>
                  <Button className="w-full justify-start" onClick={prepareBridge}>
                    <Sparkles size={14} className="mr-2" />Prepare browser bridge
                  </Button>
                </>
              ) : (
                <div className="space-y-3 rounded-lg border border-dashed bg-muted/20 p-4 text-sm">
                  <p className="font-semibold">Er is nog geen sessiepakket klaar</p>
                  <p className="text-muted-foreground">Browserkoppeling vertrekt van een sessiepakket, zodat de prompt reikwijdte, controles en een feedbacksjabloon heeft.</p>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/handoffs`)}>
                      Overdrachten openen
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/session-packs`)}>
                      Sessiepakketten openen
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/build-loop`)}>
                      Uitvoeringscyclus openen
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Browsersessies</CardTitle>
              <CardDescription>{sessions.length} {sessions.length === 1 ? "actieve browsersessie" : "actieve browsersessies"}.</CardDescription>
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
                  Nog geen browsersessies. Bereid er een voor met een bestaand sessiepakket.
                </div>
              )}
            </CardContent>
          </Card>
        </aside>

        {selectedSession ? (
          <section className="space-y-4">
            <Card className="">
              <CardHeader>
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <CardTitle>{selectedSession.title}</CardTitle>
                    <CardDescription>
                      {getBrowserBridgeTargetLabel(selectedSession.target)} - {valueLabel(selectedSession.status)} - linked to {selectedSessionPack?.title ?? selectedSession.linkedSessionPackId}
                    </CardDescription>
                  </div>
                  <Badge className="w-fit" variant={statusVariant(selectedSession.status)}>{selectedSession.status}</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={copyPrompt}><ClipboardCopy size={14} className="mr-2" />Browserprompt kopiëren</Button>
                  <Button size="sm" variant="outline" onClick={openTarget}><ExternalLink size={14} className="mr-2" />Open {getBrowserBridgeTargetLabel(selectedSession.target)}</Button>
                  <Button size="sm" variant="outline" onClick={copyJson}><FileJson2 size={14} className="mr-2" />JSON kopiëren</Button>
                  <Button size="sm" variant="outline" onClick={copyInstructions}><ClipboardCopy size={14} className="mr-2" />Instructies kopiëren</Button>
                  <Button size="sm" variant="outline" onClick={downloadInstructions}>Instructies downloaden</Button>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button size="sm" variant="outline">
                        <Archive size={14} className="mr-2" />Archive
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Deze browsersessie archiveren?</AlertDialogTitle>
                        <AlertDialogDescription>
                          De sessie verdwijnt uit de actieve lijst. Bestaande feedback blijft beschikbaar in Uitvoeringsresultaat.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Sessie behouden</AlertDialogCancel>
                        <AlertDialogAction onClick={archiveSession}>Sessie archiveren</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
                <pre className="pb-tile max-h-96 overflow-auto whitespace-pre-wrap p-4 text-xs">{selectedSession.promptText}</pre>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><MessageSquareText size={18} /> Browserantwoord plakken</CardTitle>
                <CardDescription>Plak het eindantwoord van ChatGPT of Codex. ProjectBrain leest het alleen als concept.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <Textarea
                  value={responseText}
                  onChange={(event) => setResponseText(event.target.value)}
                  placeholder="Plak hier het volledige antwoord, met gewijzigde bestanden, controles, waarschuwingen, open punten en wat niet gewijzigd is…"
                  className="min-h-[260px] font-mono text-xs"
                  disabled={feedbackAlreadyCreated}
                />
                {feedbackAlreadyCreated ? (
                  <div className="pb-tile p-3 text-sm text-info">
                    <p className="font-semibold">Er is al een feedbackconcept</p>
                    <p className="mt-1">Ga naar Uitvoeringsresultaat om het antwoord te beoordelen, te accepteren of om te zetten.</p>
                    <Button size="sm" variant="outline" className="mt-3 bg-background" onClick={() => navigate(`/projects/${project.id}/execution-feedback`)}>
                      Uitvoeringsresultaat openen
                    </Button>
                  </div>
                ) : null}
                {parsedResponse ? (
                  <div className="pb-tile p-3 text-sm">
                    <p className="font-semibold">Voorbeeld van het gelezen antwoord</p>
                    <p className="mt-1 text-muted-foreground">{parsedResponse.summary}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Badge variant="outline">suggested {parsedResponse.suggestedStatus}</Badge>
                      <Badge variant={parsedResponse.warnings.length ? "default" : "secondary"}>{parsedResponse.warnings.length} warning {parsedResponse.warnings.length === 1 ? "signal" : "signals"}</Badge>
                    </div>
                  </div>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" disabled={feedbackAlreadyCreated || !responseText.trim()} onClick={pasteResponse}>Antwoord toevoegen</Button>
                  <Button size="sm" variant="outline" disabled={!feedbackAlreadyCreated && !selectedSession.responseText?.trim() && !responseText.trim()} onClick={createFeedback}>
                    <TerminalSquare size={14} className="mr-2" />{feedbackAlreadyCreated ? "Feedbackconcept openen" : "Feedbackconcept maken"}
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Verloop</CardTitle>
                <CardDescription>Controleerbaar verloop van deze sessie.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {selectedSession.statusTimeline.map((event, index) => (
                  <div key={`${event.status}-${event.at}-${index}`} className="pb-tile p-3 text-sm">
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
              <CardTitle>Geen browsersessie gekozen</CardTitle>
              <CardDescription>Bereid een browsersessie voor met een sessiepakket om te beginnen.</CardDescription>
            </CardHeader>
          </Card>
        )}
      </div>
    </div>
  );
};

export default BrowserBridge;
