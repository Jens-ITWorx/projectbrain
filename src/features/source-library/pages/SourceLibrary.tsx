"use client";

import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Archive, BookOpen, FileUp, GitBranch, Image, Link2, Library, Loader2, RefreshCw, Send, Sparkles } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Label, Textarea } from "@/components/ui";
import { PageHeader } from "@/components/ui/PageHeader";
import { ConfirmActionButton } from "@/shared/components/ConfirmActionButton";
import { useProject } from "@/shared/contexts/ProjectContext";
import { getBuildLoopModuleExplanation } from "@/shared/lib/buildLoopWalkthrough";
import type { ProjectSourceKind } from "@/shared/lib/model";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { showError, showSuccess } from "@/utils/toast";
import { realClient } from "@/shared/api/realClient";

const sourceKinds: Array<{ value: ProjectSourceKind; label: string; helper: string }> = [
  { value: "document", label: "Document", helper: "PDF, Word, markdown, repositorynotities of geëxporteerde specificaties." },
  { value: "link", label: "Link", helper: "Externe documentatie, referentiemateriaal of bron-URL's." },
  { value: "text", label: "Tekst", helper: "Briefing, vergadernotities, AI-uitvoer of vereisten." },
  { value: "image", label: "Afbeelding/media", helper: "Screenshots of visuele assets voor handleidingen en documentatie." },
];

const statusVariant = (status: string) => {
  if (status === "promoted" || status === "queued") return "default";
  if (status === "processed") return "secondary";
  if (status === "archived") return "outline";
  return "outline";
};

const SourceLibrary = () => {
  const { projectId } = useParams();
  const { findProjectById, addProjectSource, promoteSourceToReview, archiveProjectSource, reloadProjectData } = useProject();
  const project = projectId ? findProjectById(projectId) : undefined;
  const isLiveMode = projectBrainClientMode === "real";
  const [kind, setKind] = useState<ProjectSourceKind>("document");
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [syncing, setSyncing] = useState(false);

  const sources = useMemo(() => project?.sourceLibrary ?? [], [project]);
  const assets = useMemo(() => project?.mediaAssets ?? [], [project]);
  const activeSources = sources.filter((item) => item.status !== "archived");
  const imageAssets = assets.filter((item) => item.assetType === "image" || item.assetType === "embedded-media");
  const queuedSources = sources.filter((item) => item.status === "queued" || item.createdReviewItemId).length;
  const gitSources = sources.filter((item) => item.inputMode === "git" && item.status !== "archived");
  const lastGitSync = gitSources.map((item) => item.lastSyncedAt).filter(Boolean).sort().at(-1);
  const moduleExplanation = getBuildLoopModuleExplanation("source-library");
  const hasRequiredInput = kind === "link"
    ? /^https?:\/\//i.test(url.trim())
    : kind === "text"
      ? Boolean(text.trim())
      : Boolean(files.length || text.trim());
  const sourceInputHint = kind === "link"
    ? "Voeg een volledige http(s)-link toe."
    : kind === "text"
      ? "Plak de tekst die als originele bron bewaard moet blijven."
      : "Kies minstens één bestand of voeg extractienotities toe.";

  const submit = () => {
    if (!projectId) return;
    if (isLiveMode) {
      showError("Source Library writes are unavailable in live mode until a database-backed source endpoint is enabled.");
      return;
    }
    if (!hasRequiredInput) {
      showError(sourceInputHint);
      return;
    }
    const fallbackTitle = title || files[0]?.name || url || "Untitled source";
    const inputMode = files.length ? "upload" : url ? "url" : text ? "paste" : "manual";
    const source = addProjectSource(projectId, {
      title: fallbackTitle,
      kind,
      inputMode,
      text: text || url || files.map((file) => file.name).join("\n"),
      url: url || undefined,
      originalName: files[0]?.name,
      assetFiles: files.map((file) => ({ name: file.name, type: file.type, size: file.size })),
    });
    if (source) {
      setTitle("");
      setUrl("");
      setText("");
      setFiles([]);
      setFileInputKey((current) => current + 1);
      showSuccess("Source saved to the project library");
    }
  };

  const syncGit = async () => {
    if (!projectId) return;
    setSyncing(true);
    try {
      const result = (await realClient.projects.syncGitSources(projectId)).data;
      await reloadProjectData();
      showSuccess(`${result.created} nieuwe en ${result.updated} gewijzigde Git-bronnen gesynchroniseerd`);
      if (result.errors.length) showError(`${result.errors.length} repository(s) konden niet volledig worden gelezen.`);
    } catch (caught) { showError(caught instanceof Error ? caught.message : "Git-bronnen konden niet worden gesynchroniseerd."); }
    finally { setSyncing(false); }
  };

  const promote = (sourceId: string) => {
    if (!projectId) return;
    if (isLiveMode) {
      showError("Queueing Source Library items is unavailable in live mode.");
      return;
    }
    const source = sources.find((item) => item.id === sourceId);
    if (!source || source.createdReviewItemId) {
      showError("Deze bron staat al in review of is niet meer beschikbaar.");
      return;
    }
    try {
      promoteSourceToReview(projectId, sourceId);
      showSuccess("Bron staat klaar in de reviewwachtrij");
    } catch {
      showError("Deze bron kon niet aan de reviewwachtrij worden toegevoegd.");
    }
  };

  const archive = (sourceId: string) => {
    if (!projectId) return;
    if (isLiveMode) {
      showError("Archiving Source Library items is unavailable in live mode.");
      return;
    }
    const source = sources.find((item) => item.id === sourceId);
    if (!source || source.status === "archived") {
      showError("Deze bron is al gearchiveerd of niet meer beschikbaar.");
      return;
    }
    try {
      archiveProjectSource(projectId, sourceId);
      showSuccess("Bron gearchiveerd");
    } catch {
      showError("Deze bron kon niet worden gearchiveerd.");
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Bronnen"
        subtitle="Bewaar eerst de oorspronkelijke input. Pas na beoordeling kan informatie doorstromen naar documentatie, kennis of contextpakketten."
      />

      {isLiveMode ? <Card className="border-primary/30 bg-primary/5"><CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="flex items-center gap-2 font-medium"><GitBranch className="h-4 w-4" /> Git-bronnen {gitSources.length ? "zijn gekoppeld" : "nog synchroniseren"}</p><p className="mt-1 text-sm text-muted-foreground">{gitSources.length ? `${gitSources.length} veilige repositorybronnen beschikbaar${lastGitSync ? ` · bijgewerkt ${new Date(lastGitSync).toLocaleString("nl-BE")}` : ""}.` : "README, architectuur, ADR's en documentatie worden veilig uit de gekoppelde Git-repository opgehaald."}</p></div><Button onClick={() => void syncGit()} disabled={syncing}>{syncing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />} {gitSources.length ? "Git-bronnen bijwerken" : "Git-bronnen ophalen"}</Button></CardContent></Card> : null}

      {!isLiveMode ? <Card className="border-l-4 border-l-primary">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2"><FileUp className="h-5 w-5" /> Extra bron toevoegen</CardTitle>
            <Badge variant="outline">{activeSources.length} actief · {queuedSources} in review</Badge>
          </div>
          <CardDescription>{isLiveMode ? "Git-bronnen staan hierboven. Handmatige uploads volgen in een volgende duurzame opslagstap." : "Kies het soort bron; het formulier toont alleen de invoer die daarvoor nodig is."}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3">
            {sourceKinds.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setKind(option.value)}
                aria-pressed={kind === option.value}
                className={`rounded-xl border p-3 text-left transition hover:border-primary/50 ${kind === option.value ? "border-primary bg-primary/5" : "bg-background"}`}
              >
                <p className="font-medium">{option.label}</p>
                <p className="mt-1 line-clamp-3 text-xs leading-5 text-muted-foreground">{option.helper}</p>
              </button>
            ))}
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            <label className="space-y-2">
              <Label htmlFor="source-title">Titel <span className="font-normal text-muted-foreground">(optioneel)</span></Label>
              <Input id="source-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Bijvoorbeeld onboardingnotities" />
            </label>
            {kind === "link" ? <label className="space-y-2">
              <Label htmlFor="source-url">Volledige URL</Label>
              <Input id="source-url" type="url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://docs.example.com/..." aria-describedby="source-input-hint" />
            </label> : null}
          </div>
          {kind === "document" || kind === "image" ? <label className="block space-y-2">
            <Label htmlFor="source-files">Bestandsselectie</Label>
            <Input key={fileInputKey} id="source-files" type="file" multiple onChange={(event) => setFiles(Array.from(event.target.files ?? []))} />
            <p className="text-xs leading-5 text-muted-foreground">In lokale modus worden bestandsnaam, type en grootte bewaard; voeg hieronder tekst toe als de inhoud zelf nodig is.</p>
            {files.length ? <p className="text-xs font-medium">Geselecteerd: {files.map((file) => file.name).join(", ")}</p> : null}
          </label> : null}
          {kind !== "link" ? <label className="block space-y-2">
            <Label htmlFor="source-text">{kind === "text" ? "Brontekst" : "Tekst of extractienotities"}</Label>
            <Textarea id="source-text" value={text} onChange={(event) => setText(event.target.value)} className="min-h-32" placeholder={kind === "text" ? "Plak hier de oorspronkelijke tekst…" : "Plak relevante tekst, afbeeldingsbeschrijvingen of extractienotities…"} aria-describedby="source-input-hint" />
          </label> : null}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/20 p-3 text-sm">
            <div>
              <p className="font-medium">Hierna</p>
              <p id="source-input-hint" className="text-muted-foreground">{hasRequiredInput ? "De bron wordt bewaard en kan daarna afzonderlijk naar review." : sourceInputHint}</p>
            </div>
            <Button onClick={submit} disabled={isLiveMode || !hasRequiredInput} title={isLiveMode ? "Durable Source Library writes are not available in live mode" : undefined}><Sparkles className="mr-2 h-4 w-4" /> Bron bewaren</Button>
          </div>
        </CardContent>
      </Card> : null}

      <details className="rounded-xl border bg-card" data-audit-marker="Use this when:">
        <summary className="cursor-pointer list-none rounded-xl p-4 font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          Hoe bronnen doorstromen naar projectgeheugen
          <span className="mt-1 block text-xs font-normal text-muted-foreground">Handleiding, module-uitvoer en volgende stap.</span>
        </summary>
        <div className="border-t p-4 text-sm leading-6 text-muted-foreground">
          <p className="font-medium text-foreground">{moduleExplanation.title}</p>
          <p className="mt-1">Gebruik dit wanneer: {moduleExplanation.useWhen}</p>
          <p>Resultaat: {moduleExplanation.outputs}</p>
          <p>Daarna: {moduleExplanation.nextStep}</p>
        </div>
      </details>

      <section className="space-y-3" aria-labelledby="active-sources-title">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Projectgeheugen</p>
            <h2 id="active-sources-title" className="mt-1 flex items-center gap-2 text-lg font-semibold"><Library className="h-5 w-5 text-primary" /> Actieve bronnen</h2>
          </div>
          <Badge variant="secondary">{activeSources.length} zichtbaar</Badge>
        </div>
        {activeSources.length ? activeSources.map((source) => {
          const linkedAssets = assets.filter((asset) => source.extractedAssetIds.includes(asset.id));
          return (
            <details key={source.id} className="group rounded-xl border bg-card">
              <summary className="flex cursor-pointer list-none items-start justify-between gap-3 rounded-xl p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{source.title}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">{source.kind} · {new Date(source.createdAt).toLocaleDateString("nl-BE")} · {linkedAssets.length} assets</span>
                </span>
                <span className="flex shrink-0 flex-wrap justify-end gap-2">
                  <Badge variant={statusVariant(source.status)}>{source.status}</Badge>
                  <Badge variant="outline" className="group-open:hidden">Details</Badge>
                </span>
              </summary>
              <div className="space-y-4 border-t p-4">
                <p className="text-sm leading-6 text-muted-foreground">{source.summary}</p>
                {source.url ? <a className="inline-flex items-center gap-2 text-sm text-primary hover:underline" href={source.url} target="_blank" rel="noreferrer"><Link2 className="h-4 w-4" /> Oorspronkelijke link openen</a> : null}
                <div className="flex flex-wrap gap-2">
                  {source.suggestedDocumentationTargets.map((target) => <Badge key={target} variant="secondary"><BookOpen className="mr-1 h-3 w-3" /> {target}</Badge>)}
                  {source.suggestedContextPackIds.map((packId) => <Badge key={packId} variant="outline">pakket: {packId}</Badge>)}
                </div>
                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                  <Button size="sm" onClick={() => promote(source.id)} disabled={isLiveMode || Boolean(source.createdReviewItemId)} title={isLiveMode ? "Niet beschikbaar zonder duurzame bronopslag" : undefined}><Send className="mr-2 h-4 w-4" /> {source.createdReviewItemId ? "In reviewwachtrij" : "Naar review"}</Button>
                  <Button size="sm" variant="outline" asChild><Link to={`/projects/${projectId}/documentation`}>Documentatie</Link></Button>
                  <Button size="sm" variant="outline" asChild><Link to={`/projects/${projectId}/context-packs`}>Contextpakketten</Link></Button>
                  <ConfirmActionButton
                    title="Deze bron archiveren?"
                    description="De bron verdwijnt uit de actieve lijst. Afgeleide reviews, contextpakketten en geschiedenis blijven beschikbaar."
                    confirmLabel="Bron archiveren"
                    cancelLabel="Bron behouden"
                    onConfirm={() => archive(source.id)}
                    buttonProps={{ size: "sm", variant: "ghost", disabled: isLiveMode, title: isLiveMode ? "Niet beschikbaar zonder duurzame bronopslag" : undefined }}
                  >
                    <Archive className="mr-2 h-4 w-4" /> Archiveren
                  </ConfirmActionButton>
                </div>
              </div>
            </details>
          );
        }) : (
          <Card><CardContent className="p-6 text-sm text-muted-foreground">{isLiveMode ? "Nog geen Git-bronnen gevonden. Synchroniseer hierboven of controleer de repositorykoppeling van dit project." : "Nog geen actieve bronnen. Voeg hierboven een document, link, tekst of mediapakket toe."}</CardContent></Card>
        )}
      </section>

      <details className="rounded-xl border bg-card">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className="flex items-center gap-2 font-medium"><Image className="h-5 w-5 text-muted-foreground" /> Media en verwerkingsdetails</span>
          <Badge variant="outline">{imageAssets.length} media · {assets.length} assets</Badge>
        </summary>
        <div className="grid gap-4 border-t p-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="space-y-3">
            {assets.length ? assets.map((asset) => (
              <div key={asset.id} className="rounded-lg border bg-muted/20 p-3">
                <div className="flex items-start justify-between gap-3"><div><p className="font-medium">{asset.filename}</p><p className="mt-1 text-xs leading-5 text-muted-foreground">{asset.description}</p></div><Badge variant="outline">{asset.assetType}</Badge></div>
                <p className="mt-2 text-xs text-muted-foreground">Bron: {asset.extractedFrom} · relevantie {asset.relevance}</p>
              </div>
            )) : <p className="text-sm text-muted-foreground">Nog geen afgeleide media. Selecteer bestanden of plak afbeeldingsverwijzingen in de brontekst.</p>}
          </div>
          <div className="rounded-lg border bg-muted/20 p-4 text-sm">
            <p className="font-semibold">Veilige doorstroom</p>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-muted-foreground">
              <li>Bewaar de oorspronkelijke bron.</li>
              <li>Controleer afgeleide assets.</li>
              <li>Stuur de bron naar review.</li>
              <li>Gebruik alleen goedgekeurde informatie verder.</li>
            </ol>
            <Button asChild variant="outline" className="mt-4 w-full"><Link to={`/projects/${projectId}/review-queue`}>Reviewwachtrij openen</Link></Button>
          </div>
        </div>
      </details>
    </div>
  );
};

export default SourceLibrary;
