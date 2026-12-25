"use client";

import { valueLabel } from "@/shared/lib/valueLabels";
import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { labRoutesAvailable } from "@/shared/lib/labRoutes";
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
      showSuccess("Codex-sessiepakket aangemaakt");
    }
  };

  const copyPack = async (pack: CodexSessionPack, format: CodexSessionPackExportFormat) => {
    await navigator.clipboard?.writeText(packText(pack, format));
    showSuccess(format === "json" ? "JSON van sessiepakket gekopieerd" : "Markdown van sessiepakket gekopieerd");
  };

  const downloadPack = (pack: CodexSessionPack, format: CodexSessionPackExportFormat) => {
    downloadTextFile(
      `${project.id}-${pack.id}.${format === "json" ? "json" : "md"}`,
      packText(pack, format),
      format === "json" ? "application/json;charset=utf-8" : "text/markdown;charset=utf-8",
    );
    showSuccess(format === "json" ? "JSON van sessiepakket gedownload" : "Markdown van sessiepakket gedownload");
  };

  const downloadBundle = (pack: CodexSessionPack) => {
    downloadCodexSessionPackBundle(pack);
    showSuccess("Bestanden van sessiepakket gedownload");
  };

  const downloadZip = (pack: CodexSessionPack) => {
    downloadCodexSessionPackZip(pack);
    setLastDownloadedPackId(pack.id);
    showSuccess("ZIP van sessiepakket gedownload: alleen instructies en scripts");
  };

  const copyFeedbackTemplate = async (pack: CodexSessionPack) => {
    await navigator.clipboard?.writeText(formatImportableFeedbackTemplate(pack));
    showSuccess("Importeerbaar feedbacksjabloon gekopieerd");
  };

  const downloadFeedbackTemplate = (pack: CodexSessionPack) => {
    downloadTextFile(`${project.id}-${pack.id}-feedback-template.md`, formatFeedbackTemplateMarkdown(pack), "text/markdown;charset=utf-8");
    showSuccess("Feedbacksjabloon gedownload");
  };

  const copyReadme = async (pack: CodexSessionPack) => {
    await navigator.clipboard?.writeText(formatSessionPackReadme(pack));
    showSuccess("Snelstart-README gekopieerd");
  };

  const archiveSelected = () => {
    if (!selected) return;
    archiveCodexSessionPack(project.id, selected.id);
    setSelectedId("");
    showSuccess("Sessiepakket gearchiveerd");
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
        title="Sessiepakketten"
        subtitle="Een sessiepakket is gecontroleerde invoer voor een Codex-bouwsessie: overdracht, impactbeoordeling, profielen, repositorybewijs, controleplan, rollbacknotities en feedbacksjabloon in één pakket."
        actions={
          <div className="flex flex-wrap gap-2 sm:justify-end">
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/handoffs`)}>
              <TerminalSquare size={14} className="mr-2" />Codex-overdrachten
            </Button>
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/build-loop`)}>
              <Workflow size={14} className="mr-2" />Uitvoeringscyclus
            </Button>
            {labRoutesAvailable ? <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/browser-bridge`)}>
              <MessageSquareText size={14} className="mr-2" />Browserkoppeling
            </Button> : null}
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/execution-feedback`)}>
              <PackageCheck size={14} className="mr-2" />Feedback toevoegen
            </Button>
          </div>
        }
      />

      <Card className={packs.length ? undefined : "bg-warning/10"}>
        <CardContent className="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap gap-2">
              <Badge variant={packs.length ? "secondary" : "outline"}>{packs.length ? "Pakket klaar" : "Volgende actie"}</Badge>
              <Badge variant="outline">{handoffsWithoutPack.length} {handoffsWithoutPack.length === 1 ? "overdracht" : "overdrachten"} zonder pakket</Badge>
            </div>
            <p className="mt-3 text-sm font-semibold">
              {packs.length ? "Voer het gekozen sessiepakket uit en leg daarna de feedback vast." : "Maak een Codex-overdracht voordat je een sessie in een pakket zet."}
            </p>
            <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
              {packs.length
                ? "Download de ZIP met instructies en scripts of gebruik de Browserkoppeling en importeer daarna het uiteindelijke Codex-antwoord als feedback die eerst beoordeeld wordt."
                : "Sessiepakketten hebben eerst een afgebakende overdracht nodig. Ga naar Overdrachten of de Uitvoeringscyclus, maak de gecontroleerde instructie en kom hier terug om die te verpakken."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {packs.length ? (
              <>
                <Button size="sm" onClick={() => selected ? downloadZip(selected) : undefined} disabled={!selected}>
                  <FileArchive size={14} className="mr-2" />ZIP downloaden
                </Button>
                {labRoutesAvailable ? <Button size="sm" variant="outline" onClick={prepareBrowserBridge} disabled={!selected}>
                  <MessageSquareText size={14} className="mr-2" />Browserkoppeling
                </Button> : null}
              </>
            ) : (
              <>
                <Button size="sm" onClick={() => navigate(`/projects/${project.id}/handoffs`)}>
                  <TerminalSquare size={14} className="mr-2" />Overdrachten openen
                </Button>
                <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/build-loop`)}>
                  <Workflow size={14} className="mr-2" />Uitvoeringscyclus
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
        title="Een sessiepakket is niet de eindstreep"
        description="Download de ZIP met gecontroleerde instructies en scripts, voer die uit, importeer dan de Codex-feedback en beoordeel het bewijs voordat de projectkennis wijzigt."
      />

      <section className="grid gap-3 md:grid-cols-4">
        <Card className=""><CardHeader className="pb-2"><CardDescription>Actieve pakketten</CardDescription></CardHeader><CardContent className="text-3xl font-semibold">{packs.length}</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Overdrachten zonder pakket</CardDescription></CardHeader><CardContent className="text-3xl font-semibold">{handoffsWithoutPack.length}</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Gemiddelde kwaliteit</CardDescription></CardHeader><CardContent className="text-3xl font-semibold">{packs.length ? Math.round(packs.reduce((sum, pack) => sum + pack.qualityScore.score, 0) / packs.length) : 0}%</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardDescription>Waarschuwingen</CardDescription></CardHeader><CardContent className="text-3xl font-semibold">{packs.reduce((sum, pack) => sum + pack.warnings.length, 0)}</CardContent></Card>
      </section>

      <Card className="border-dashed bg-transparent shadow-none">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2"><ShieldCheck size={18} /> Uitvoerpad van het sessiepakket</CardTitle>
          <CardDescription>
            Gebruik dit pad als de overdracht klaar is: maak een pakket, download gecontroleerde instructies en sjablonen, voer ze uit in Codex en importeer daarna het uitvoeringsresultaat. Sessiepakketten exporteren niet de hele repository.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 md:grid-cols-5">
          {[
            ["1. Overdracht", handoffs.length ? "ready" : "needed"],
            ["2. Pakket", selected ? "ready" : "next"],
            ["3. ZIP/bestanden", selected ? `${buildCodexSessionPackFiles(selected).length} files` : "waiting"],
            ["4. Codex-uitvoering", selected?.validationPlan.requiredCommands.length ? "prepared" : "controle nodig"],
            ["5. Feedback", "importeren na de uitvoering"],
          ].map(([label, state]) => (
            <div key={label} className="pb-tile p-3 text-sm">
              <Badge variant={state === "ready" || state === "prepared" ? "secondary" : "outline"}>{state}</Badge>
              <p className="mt-2 font-semibold">{label}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className="border-dashed bg-transparent shadow-none">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><FileArchive size={18} /> Exportgrens</CardTitle>
          <CardDescription>
            De ZIP-actie is bewust beperkt: ze downloadt alleen instructies en scripts. Ze bevat nooit broncode, repositoryback-ups, buildoutput of dumps van projectgegevens. Aanbevolen export: ZIP met instructies en scripts downloaden. Secundaire acties zijn kopieer- en downloadvarianten voor audit en inspectie; risicoacties staan los van normale exports. De Browserkoppeling is het pad zonder API-kosten om het gekozen pakket via je eigen ChatGPT- of Codex-browsersessie uit te voeren; ProjectBrain bereidt alleen prompts voor en verwerkt geplakte antwoorden.
          </CardDescription>
        </CardHeader>
      </Card>

      <Card className="">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2"><ShieldCheck size={18} /> Controle door de operator vóór Codex</CardTitle>
          <CardDescription>
            Gebruik dit als productiecontrole van de overdracht voordat je een sessiepakket downloadt of uitvoert. Het pad blijft expliciet, ook als niemand de documentatie eromheen heeft gelezen.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2 md:grid-cols-4">
          {[
            ["Task", selected ? "ready" : "pakket kiezen", selected?.objective ?? "Kies of maak eerst een pakket."],
            ["Scope", selected?.allowedFiles.length ? "bounded" : "missing", selected ? `${selected.allowedFiles.length} toegestane ${selected.allowedFiles.length === 1 ? "bestand" : "bestanden"}, ${selected.forbiddenChanges.length} verboden ${selected.forbiddenChanges.length === 1 ? "regel" : "regels"}.` : "Geen pakket gekozen."],
            ["Validation", selected?.validationPlan.requiredCommands.length ? "ready" : "missing", selected ? `${selected.validationPlan.requiredCommands.length} vereiste commando('s).` : "Geen pakket gekozen."],
            ["Feedback", selected?.feedbackTemplate.finalReportTemplate.trim() ? "ready" : "missing", "Uitvoeringsresultaat is de enige plek waar de uitvoer van een uitvoering controleerbaar bewijs wordt."],
          ].map(([label, state, detail]) => (
            <div key={label} className="pb-tile p-3 text-sm">
              <Badge variant={state === "ready" || state === "bounded" ? "secondary" : "outline"}>{state}</Badge>
              <p className="mt-2 font-semibold">{label}</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{detail}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      {handoffsWithoutPack.length ? (
        <Card className="bg-warning/10">
          <CardHeader>
            <CardTitle>Sessiepakket maken</CardTitle>
            <CardDescription>Goedgekeurde impactbeoordelingen verbeteren de kwaliteit, maar een pakket kan eerder worden gemaakt om ontbrekende waarborgen te tonen.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 lg:grid-cols-2">
            {handoffsWithoutPack.slice(0, 6).map((handoff) => (
              <button key={handoff.id} type="button" onClick={() => createPack(handoff.id)} className="rounded-lg border bg-background p-3 text-left transition hover:border-primary/50">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="font-semibold">{handoff.title}</p>
                  <Badge>{handoff.qualityScore.score}%</Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{valueLabel(handoff.sourceType)} - {handoff.allowedFiles.length} bestanden - {handoff.validationMatrix.length} controlecommando's</p>
              </button>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Bestaande pakketten</CardTitle>
            <CardDescription>Kies de gecontroleerde invoer voor de Codex-sessie.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {packs.length ? packs.map((pack) => (
              <button key={pack.id} type="button" onClick={() => setSelectedId(pack.id)} className={`w-full rounded-lg border p-3 text-left transition hover:border-primary/50 ${selected?.id === pack.id ? "border-primary" : "bg-background"}`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="font-semibold">{pack.title}</p>
                  <Badge>{pack.qualityScore.score}%</Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{pack.validationPlan.requiredCommands.length} vereiste controles - {pack.warnings.length} {pack.warnings.length === 1 ? "waarschuwing" : "waarschuwingen"}</p>
              </button>
            )) : (
              <div className="space-y-3 rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                <p>Nog geen sessiepakketten. Maak er een vanuit een Codex-overdracht voordat je de volgende bouwsessie uitvoert.</p>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/handoffs`)}>
                    Codex-overdracht maken
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/build-loop`)}>
                    Terug naar de Uitvoeringscyclus
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {selected ? (
          <section className="space-y-4">
            <Card className="">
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
                  <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Pakketkwaliteit</p><p className="text-xl font-semibold">{selected.qualityScore.score}%</p></div>
                  <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Controleplan compleet</p><p className="text-xl font-semibold">{selected.validationPlan.requiredCommands.length ? "Yes" : "No"}</p></div>
                  <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Feedbacksjabloon compleet</p><p className="text-xl font-semibold">{selected.feedbackTemplate.finalReportTemplate.trim() ? "Yes" : "No"}</p></div>
                  <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Bundelbestanden</p><p className="text-xl font-semibold">{buildCodexSessionPackFiles(selected).length}</p></div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge variant={selected.linkedHandoffReviewId ? "secondary" : "outline"}>{selected.linkedHandoffReviewId ? "beoordeling gekoppeld" : "beoordeling ontbreekt"}</Badge>
                  <Badge variant="outline">{selected.allowedFiles.length} toegestane bestanden</Badge>
                  <Badge variant="outline">{selected.expectedFileImpacts.length} verwachte impact</Badge>
                  <Badge variant="outline">{selected.validationPlan.requiredCommands.length} vereiste controles</Badge>
                </div>
                {selected.warnings.length ? (
                  <div className="rounded-lg border border-warning/30 bg-background p-3 text-warning">
                    <p className="font-semibold">Waarschuwingen</p>
                    <ul className="mt-2 list-disc space-y-1 pl-5">{selected.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
                  </div>
                ) : null}
                <ActionGroup
                  primary={
                    <>
                      <Button size="sm" onClick={() => downloadZip(selected)} aria-label={`Download ${selected.title} ZIP met instructies en scripts`}>
                        <FileArchive size={14} className="mr-2" />ZIP met instructies en scripts downloaden
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/execution-feedback?sessionPackId=${selected.id}`)} aria-label={`Uitvoeringsresultaat toevoegen voor ${selected.title}`}>
                        <ShieldCheck size={14} className="mr-2" />Feedback toevoegen
                      </Button>
                      {labRoutesAvailable ? <Button size="sm" variant="outline" onClick={prepareBrowserBridge} aria-label={`Browserkoppeling voorbereiden voor ${selected.title}`}>
                        <MessageSquareText size={14} className="mr-2" />Browserkoppeling voorbereiden
                      </Button> : null}
                    </>
                  }
                  secondary={
                    <>
                      <Button size="sm" variant="outline" onClick={() => copyPack(selected, "markdown")} aria-label={`Kopieer ${selected.title} markdown`}>
                        <ClipboardCopy size={14} className="mr-2" />Markdown kopiëren
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => downloadPack(selected, "markdown")} aria-label={`Download ${selected.title} markdown`}>
                        <Download size={14} className="mr-2" />Markdown downloaden
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => copyPack(selected, "json")} aria-label={`Kopieer ${selected.title} JSON`}>
                        <FileJson2 size={14} className="mr-2" />JSON kopiëren
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => downloadPack(selected, "json")} aria-label={`Download ${selected.title} JSON`}>
                        <Download size={14} className="mr-2" />JSON downloaden
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => downloadBundle(selected)} aria-label={`Exporteer ${selected.title} bestanden van sessiepakket apart`}>
                        <FileArchive size={14} className="mr-2" />Bestanden van sessiepakket exporteren
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => copyFeedbackTemplate(selected)} aria-label={`Kopieer ${selected.title} feedbacksjabloon`}>
                        <ClipboardCopy size={14} className="mr-2" />Feedbacksjabloon kopiëren
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => downloadFeedbackTemplate(selected)} aria-label={`Download ${selected.title} feedbacksjabloon`}>
                        <Download size={14} className="mr-2" />Feedbacksjabloon downloaden
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => copyReadme(selected)} aria-label={`Kopieer ${selected.title} snelstart-README`}>
                        <ClipboardCopy size={14} className="mr-2" />Snelstart-README kopiëren
                      </Button>
                    </>
                  }
                  danger={
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button size="sm" variant="outline" aria-label={`Archive ${selected.title}`}>
                          <Archive size={14} className="mr-2" />Archiveren
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Dit sessiepakket archiveren?</AlertDialogTitle>
                          <AlertDialogDescription>
                            Het pakket verdwijnt uit de lijst met actieve sessiepakketten. Bestaande feedback en geschiedenis blijven beschikbaar voor beoordeling.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Pakket behouden</AlertDialogCancel>
                          <AlertDialogAction onClick={archiveSelected}>Pakket archiveren</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  }
                  note="Aanbevolen export: ZIP met instructies en scripts downloaden. Andere exports dienen voor inspectie, foutopsporing of audit."
                />
                <Card className={`border-dashed ${selectedWasDownloaded ? "border-primary/40" : "bg-transparent"}`}>
                  <CardHeader className="pb-3">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                      <div>
                        <CardTitle className="flex items-center gap-2 text-base"><ShieldCheck size={17} /> Volgende stap na het downloaden</CardTitle>
                        <CardDescription>
                          Plak na het uitvoeren van dit sessiepakket in Codex het eindrapport terug in Uitvoeringsresultaat, met precies dit pakket gekozen.
                        </CardDescription>
                      </div>
                      <Badge variant={selectedWasDownloaded ? "secondary" : "outline"}>
                        {selectedWasDownloaded ? "ZIP gedownload" : "wacht op uitvoering"}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="grid gap-3 md:grid-cols-3">
                    <div className="pb-tile p-3">
                      <p className="font-semibold">1. Voer het pakket uit</p>
                      <p className="mt-1 text-xs text-muted-foreground">Gebruik de inhoud van de ZIP in Codex. De ZIP bevat alleen instructies en scripts.</p>
                    </div>
                    <div className="pb-tile p-3">
                      <p className="font-semibold">2. Houd het rapportformaat aan</p>
                      <p className="mt-1 text-xs text-muted-foreground">Gebruik feedback-template.md of het importeerbare feedbacksjabloon zodat de controle-uitvoer leesbaar blijft.</p>
                    </div>
                    <div className="pb-tile p-3">
                      <p className="font-semibold">3. Importeer het uitvoeringsresultaat</p>
                      <p className="mt-1 text-xs text-muted-foreground">Projectkennis verandert pas nadat feedback is geïmporteerd en beoordeeld.</p>
                    </div>
                    <div className="md:col-span-3 flex flex-wrap gap-2">
                      <Button size="sm" onClick={() => navigate(`/projects/${project.id}/execution-feedback?sessionPackId=${selected.id}`)} aria-label={`Uitvoeringsresultaat openen voor ${selected.title}`}>
                        <ShieldCheck size={14} className="mr-2" />Uitvoeringsresultaat voor dit pakket openen
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => copyFeedbackTemplate(selected)} aria-label={`Importeerbaar feedbacksjabloon kopiëren voor ${selected.title}`}>
                        <ClipboardCopy size={14} className="mr-2" />Importeerbaar feedbacksjabloon kopiëren
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => downloadFeedbackTemplate(selected)} aria-label={`Feedbacksjabloon downloaden voor ${selected.title}`}>
                        <Download size={14} className="mr-2" />Feedbacksjabloon downloaden
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Inhoud van de bundel</CardTitle>
                <CardDescription>
                  De ZIP-export bevat alleen de gecontroleerde README van de overdracht, instructies, het feedbacksjabloon, het controlescript en metadata. Ze bevat geen broncode, repositoryback-ups, buildoutput of dumps van projectgegevens.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-2 md:grid-cols-2">
                {buildCodexSessionPackFiles(selected).map((file) => (
                  <div key={file.filename} className="pb-tile p-3 text-sm">
                    <p className="font-mono text-xs font-semibold">{file.filename}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{file.description}</p>
                  </div>
                ))}
              </CardContent>
            </Card>

            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader><CardTitle>Controleplan</CardTitle></CardHeader>
                <CardContent className="space-y-2 text-sm">
                  {selected.validationPlan.requiredCommands.map((command) => <p key={command}><code>{command}</code></p>)}
                </CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle>Feedbacksjabloon</CardTitle></CardHeader>
                <CardContent>
                  <Textarea readOnly value={selected.feedbackTemplate.finalReportTemplate} className="min-h-64 font-mono text-xs" />
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader><CardTitle>Markdown van sessiepakket</CardTitle></CardHeader>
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
