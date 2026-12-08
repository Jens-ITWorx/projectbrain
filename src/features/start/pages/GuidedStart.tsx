"use client";

import React, { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AlertCircle, ArrowRight, CheckCircle2, FileText, FolderGit2, Lightbulb, Loader2, PlayCircle, RefreshCw, Rocket, Search } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Textarea } from "@/components/ui";
import { useProject } from "@/shared/contexts/ProjectContext";
import { getProjectContinuationCandidates } from "@/shared/lib/projectStartFlow";
import { giteaApi, type GiteaRepositoryOption, type GiteaStatus } from "@/shared/api/giteaApi";
import { projectEntryPath } from "@/shared/lib/routeRegistry";

type SimpleStartPath = "existing-repo" | "idea" | "source-material" | "direct-project";

const startOptions: Array<{ id: SimpleStartPath; title: string; description: string; icon: React.ComponentType<{ size?: number }> }> = [
  { id: "existing-repo", title: "Ik heb bestaande code", description: "Kies je repository. ProjectBrain onderzoekt daarna zelf stack, structuur, tests en documentatie.", icon: FolderGit2 },
  { id: "idea", title: "Ik heb een idee", description: "Een ruwe beschrijving is genoeg. ProjectBrain helpt de richting concreet te maken.", icon: Lightbulb },
  { id: "source-material", title: "Ik heb bronnen of documenten", description: "Plak bestaande requirements, notities of andere projectinformatie.", icon: FileText },
  { id: "direct-project", title: "Ik wil iets nieuws maken", description: "Start vanaf nul en leg alleen doel, doelgroep en eerste resultaat vast.", icon: Rocket },
];

const normalizePath = (value: string | null): SimpleStartPath => {
  if (value === "existing-repo") return "existing-repo";
  if (value === "source-material") return "source-material";
  if (value === "direct-project") return "direct-project";
  return "idea";
};

const GuidedStart = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { activeProjectId, projectDataMode, projects, setActiveProjectId } = useProject();
  const [path, setPath] = useState<SimpleStartPath>(() => normalizePath(searchParams.get("path")));
  const [input, setInput] = useState("");
  const [repositoryStatus, setRepositoryStatus] = useState<GiteaStatus>();
  const [repositories, setRepositories] = useState<GiteaRepositoryOption[]>([]);
  const [repositoryLoading, setRepositoryLoading] = useState(false);
  const [repositoryError, setRepositoryError] = useState<string>();
  const [repositoryQuery, setRepositoryQuery] = useState("");
  const [selectedRepository, setSelectedRepository] = useState<GiteaRepositoryOption>();
  const [advancedAccess, setAdvancedAccess] = useState(false);
  const [repositoryAccessMode, setRepositoryAccessMode] = useState<"read_only" | "read_write">("read_write");
  const activeFlowRef = React.useRef<HTMLElement>(null);

  const continuationProject = useMemo(() => getProjectContinuationCandidates(projects, activeProjectId)[0]?.project, [activeProjectId, projects]);
  const filteredRepositories = useMemo(() => {
    const query = repositoryQuery.trim().toLowerCase();
    return repositories.filter((repository) => !repository.archived).filter((repository) => !query || `${repository.fullName} ${repository.description ?? ""}`.toLowerCase().includes(query));
  }, [repositories, repositoryQuery]);

  const loadRepositories = React.useCallback(async () => {
    setRepositoryLoading(true);
    setRepositoryError(undefined);
    if (projectDataMode !== "real") {
      setRepositoryStatus(undefined);
      setRepositories([]);
      setRepositoryError("Bestaande repositories kunnen alleen vanuit de live ProjectBrain-backend worden gekozen.");
      setRepositoryLoading(false);
      return;
    }
    try {
      const [nextStatus, nextRepositories] = await Promise.all([giteaApi.status(), giteaApi.repositories()]);
      setRepositoryStatus(nextStatus);
      setRepositories(nextRepositories);
      if (!nextStatus.reachable) setRepositoryError(nextStatus.error ?? "De code-opslag is momenteel niet bereikbaar.");
    } catch (error) {
      setRepositoryStatus(undefined);
      setRepositories([]);
      setRepositoryError(error instanceof Error ? error.message : "De repositories konden niet worden geladen.");
    } finally { setRepositoryLoading(false); }
  }, [projectDataMode]);

  React.useEffect(() => { if (path === "existing-repo") void loadRepositories(); }, [loadRepositories, path]);

  const choosePath = (next: SimpleStartPath) => {
    setPath(next);
    setSearchParams({ path: next }, { replace: true });
    setSelectedRepository(undefined);
    setInput("");
    requestAnimationFrame(() => activeFlowRef.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }));
  };

  const openExistingProject = () => {
    if (!continuationProject) return;
    setActiveProjectId(continuationProject.id);
    navigate(projectEntryPath(continuationProject.id));
  };

  const continueToSetup = () => {
    const params = new URLSearchParams({ source: "unified-start", mode: path });
    if (path === "existing-repo" && selectedRepository) {
      params.set("name", selectedRepository.name);
      params.set("description", input || selectedRepository.description || `Bestaand softwareproject ${selectedRepository.fullName}`);
      params.set("repository", selectedRepository.fullName);
      params.set("repositoryAccessMode", repositoryAccessMode);
      params.set("primaryGoal", input || "Begrijp de bestaande repository, behoud wat werkt en voer de eerstvolgende gevraagde verbetering veilig uit.");
      params.set("firstSlice", "Analyseer de bestaande code automatisch en maak het project klaar voor autonome ProjectBrain-opdrachten.");
    } else if (path === "source-material") {
      params.set("description", input);
      params.set("primaryGoal", "Zet het aangeleverde materiaal om in een helder projectdoel en een bruikbare eerste oplevering.");
      params.set("firstSlice", "Orden de broninformatie en vertaal ze naar de eerste concrete projectopdracht.");
    } else if (path === "idea") {
      params.set("description", input);
      params.set("primaryGoal", input);
      params.set("firstSlice", "Maak de kleinste waardevolle eerste versie van dit idee.");
    }
    navigate(`/projects/new?${params.toString()}`);
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <section className="rounded-2xl border bg-background p-5 shadow-sm sm:p-7">
        <Badge>Project starten</Badge>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Waar vertrek je van?</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Je hoeft ProjectBrain niet te configureren als een technisch systeem. Kies alleen wat je al hebt; ProjectBrain leidt de rest zoveel mogelijk zelf af.</p>

        {continuationProject ? <div className="mt-6 flex flex-col gap-4 rounded-xl border border-primary/30 bg-primary/5 p-4 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-wide text-primary">Verder waar je gebleven was</p><h2 className="mt-1 truncate text-lg font-semibold">{continuationProject.name}</h2><p className="mt-1 line-clamp-1 text-sm text-muted-foreground">{continuationProject.workspaceState?.primaryObjective ?? continuationProject.description}</p></div><div className="flex shrink-0 gap-2"><Button onClick={openExistingProject}><PlayCircle size={15} />Open project</Button><Button variant="outline" onClick={() => navigate("/projects")}>Alle projecten</Button></div></div> : null}

        <div className="mt-7 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {startOptions.map((option) => {
            const Icon = option.icon;
            const active = path === option.id;
            return <button key={option.id} type="button" onClick={() => choosePath(option.id)} aria-pressed={active} className={`rounded-xl border p-4 text-left transition hover:border-primary/60 hover:bg-primary/5 ${active ? "border-primary bg-primary/5 ring-2 ring-primary/10" : "bg-background"}`}><span className="flex items-start justify-between gap-2"><span className="rounded-lg border bg-background p-2"><Icon size={18} /></span>{active ? <CheckCircle2 size={17} className="text-primary" /> : null}</span><span className="mt-3 block font-semibold">{option.title}</span><span className="mt-1 block text-xs leading-5 text-muted-foreground">{option.description}</span></button>;
          })}
        </div>
      </section>

      <section ref={activeFlowRef} className="scroll-mt-24" aria-live="polite">
        {path === "existing-repo" ? (
          <Card>
            <CardHeader><CardTitle>Kies de code van je project</CardTitle><CardDescription>Na je keuze behandelt ProjectBrain de repository automatisch als primaire projectbron en analyseert het zelf wat aanwezig is.</CardDescription></CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between gap-2 rounded-lg border bg-muted/20 p-3 text-sm"><span>{repositoryStatus?.identity ? `Code-opslag verbonden als ${repositoryStatus.identity}` : "Code-opslag"}</span><Badge variant={repositoryStatus?.reachable ? "default" : "secondary"}>{repositoryLoading ? "controleren…" : repositoryStatus?.reachable ? "gereed" : "niet gereed"}</Badge></div>
              <div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input value={repositoryQuery} onChange={(event) => setRepositoryQuery(event.target.value)} className="pl-9" placeholder="Zoek projectcode…" disabled={repositoryLoading} /></div>
              {repositoryLoading ? <div className="flex min-h-32 items-center justify-center gap-2 rounded-lg border border-dashed text-sm text-muted-foreground"><Loader2 size={16} className="animate-spin" />Repositories laden…</div> : repositoryError ? <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4" role="alert"><div className="flex items-start gap-2 text-sm"><AlertCircle size={16} className="mt-0.5 shrink-0 text-destructive" /><span><strong>Projectcode niet beschikbaar.</strong><span className="mt-1 block text-muted-foreground">{repositoryError}</span></span></div><Button variant="outline" size="sm" className="mt-3" onClick={() => void loadRepositories()}><RefreshCw size={14} />Opnieuw proberen</Button></div> : <div className="max-h-80 space-y-2 overflow-y-auto rounded-lg border p-2">{filteredRepositories.map((repository) => { const active = selectedRepository?.fullName === repository.fullName; return <button key={repository.id} type="button" onClick={() => { setSelectedRepository(repository); setRepositoryAccessMode(repository.canPush ? "read_write" : "read_only"); }} className={`flex w-full items-start justify-between gap-3 rounded-lg border p-3 text-left transition hover:border-primary/60 hover:bg-primary/5 ${active ? "border-primary bg-primary/5 ring-2 ring-primary/10" : "bg-background"}`}><span className="min-w-0"><span className="block truncate font-semibold">{repository.fullName}</span><span className="mt-1 block line-clamp-2 text-xs text-muted-foreground">{repository.description || "ProjectBrain analyseert structuur, stack, tests en documentatie na het koppelen."}</span></span>{active ? <CheckCircle2 size={17} className="shrink-0 text-primary" /> : null}</button>; })}{!filteredRepositories.length && !repositoryLoading ? <p className="p-4 text-center text-sm text-muted-foreground">Geen repositories gevonden.</p> : null}</div>}
              {selectedRepository ? <div className="rounded-lg border border-primary/25 bg-primary/5 p-4"><p className="text-xs font-semibold uppercase tracking-wide text-primary">Geselecteerd</p><p className="mt-1 font-semibold">{selectedRepository.fullName}</p><p className="mt-1 text-sm text-muted-foreground">{repositoryAccessMode === "read_write" ? "ProjectBrain kan deze code lezen en veilige wijzigingen via gecontroleerde branches uitvoeren." : "ProjectBrain kan deze code analyseren maar niet wijzigen."}</p><details className="mt-3"><summary className="cursor-pointer text-xs font-medium">Technische toegangsinstelling</summary><div className="mt-2 flex flex-wrap gap-2"><Button type="button" size="sm" variant={repositoryAccessMode === "read_only" ? "default" : "outline"} onClick={() => setRepositoryAccessMode("read_only")}>Alleen lezen</Button><Button type="button" size="sm" variant={repositoryAccessMode === "read_write" ? "default" : "outline"} disabled={!selectedRepository.canPush} onClick={() => setRepositoryAccessMode("read_write")}>Veilige wijzigingen toestaan</Button></div></details><Textarea className="mt-3 min-h-24 bg-background" value={input} onChange={(event) => setInput(event.target.value)} placeholder="Optioneel: wat wil je als eerste met dit project bereiken?" /></div> : null}
              <Button size="lg" disabled={!selectedRepository} onClick={continueToSetup}>Project laten begrijpen <ArrowRight size={16} /></Button>
            </CardContent>
          </Card>
        ) : path === "source-material" ? (
          <Card className="mx-auto max-w-3xl"><CardHeader><CardTitle>Geef ProjectBrain wat je al hebt</CardTitle><CardDescription>Ruwe notities zijn voldoende. De oorspronkelijke informatie blijft als extra bron bewaard.</CardDescription></CardHeader><CardContent className="space-y-4"><Textarea value={input} onChange={(event) => setInput(event.target.value)} className="min-h-56" placeholder="Plak requirements, ontwerpnotities, samenvattingen, bestaande afspraken of andere broninformatie…" /><Button size="lg" disabled={!input.trim()} onClick={continueToSetup}>Project voorbereiden <ArrowRight size={16} /></Button></CardContent></Card>
        ) : path === "idea" ? (
          <Card className="mx-auto max-w-3xl"><CardHeader><CardTitle>Beschrijf je idee zoals je het aan iemand zou vertellen</CardTitle><CardDescription>Het hoeft niet volledig of technisch te zijn. ProjectBrain helpt ontbrekende structuur later zelf invullen.</CardDescription></CardHeader><CardContent className="space-y-4"><Textarea value={input} onChange={(event) => setInput(event.target.value)} className="min-h-48" placeholder="Bijvoorbeeld: ik wil een eenvoudig platform waarmee studenten securitytools kunnen leren gebruiken zonder alle commandline-opties te kennen…" /><Button size="lg" disabled={!input.trim()} onClick={continueToSetup}>Verder met dit idee <ArrowRight size={16} /></Button></CardContent></Card>
        ) : (
          <Card className="mx-auto max-w-3xl"><CardHeader><CardTitle>Nieuw project vanaf nul</CardTitle><CardDescription>Je vult in de volgende stap alleen de kern in. ProjectBrain stelt technische keuzes en projectstructuur zelf voor.</CardDescription></CardHeader><CardContent><Button size="lg" onClick={continueToSetup}>Project instellen <ArrowRight size={16} /></Button></CardContent></Card>
        )}
      </section>
    </div>
  );
};

export default GuidedStart;
