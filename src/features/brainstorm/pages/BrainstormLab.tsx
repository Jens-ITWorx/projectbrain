"use client";

import { valueLabel } from "@/shared/lib/valueLabels";
import { getUserFacingError } from "@/shared/lib/userFacingError";
import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  GitBranch,
  Flag,
  Layers,
  Lightbulb,
  Network,
  Plus,
  Rocket,
  Search,
  Sparkles,
  Target,
  WandSparkles,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Label,
  PageHeader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
} from "@/components/ui";
import { useProject } from "@/shared/contexts/ProjectContext";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { realClient } from "@/shared/api/realClient";
import { useProjectBrainstormsData } from "@/shared/hooks/useProjectData";
import type { BrainstormIdea, BrainstormMode, BrainstormScope, BrainstormSession } from "@/shared/lib/model";
import {
  brainstormModeOptions,
  brainstormScopeOptions,
  createBrainstormIdeaGraphSummary,
  createBrainstormMarkdown,
  createBrainstormRoadmapMarkdown,
  createBrainstormSession,
  createProjectDraftFromBrainstorm,
  summarizeBrainstorm,
} from "@/shared/lib/brainstormEngine";

const downloadTextFile = (filename: string, content: string) => {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
};

const angleClass: Record<BrainstormIdea["angle"], string> = {
  core: "bg-primary/10 text-primary border-primary/20",
  ux: "bg-info/10 text-info border-info/30",
  technical: "bg-muted/60 text-foreground border-border",
  risk: "bg-warning/10 text-warning border-warning/30",
  growth: "bg-info/10 text-info border-info/30",
  wildcard: "bg-muted/60 text-foreground border-border",
  implementation: "bg-slate-900/10 text-slate-700 border-slate-900/20",
};

const isRealMode = projectBrainClientMode === "real";

const toBrainstormPayload = (session: BrainstormSession) => ({
  title: session.title,
  prompt: session.prompt,
  scope: session.scope,
  mode: session.mode,
  status: session.status,
  targetEntityId: session.targetEntityId,
  targetEntityType: session.targetEntityType,
  generatedBy: session.generatedBy,
  contextSummary: session.contextSummary,
  ideas: session.ideas,
  clusters: session.clusters,
  outcomes: session.outcomes,
  selectedIdeaIds: session.selectedIdeaIds,
  nextActions: session.nextActions,
});


const BrainstormLab = () => {
  const navigate = useNavigate();
  const { projectId } = useParams();
  const [searchParams] = useSearchParams();
  const {
    projects,
    createBrainstorm,
    updateBrainstorm,
    convertBrainstormToFeature,
    convertBrainstormToDocumentation,
    convertBrainstormToContextPack,
    convertBrainstormToBlueprintSeed,
    convertBrainstormToInitiative,
  } = useProject();

  const project = projects.find((item) => item.id === projectId);
  const localSessions = useMemo(() => project?.brainstorms ?? [], [project]);
  const brainstormsData = useProjectBrainstormsData(project?.id, localSessions);
  const sessions = brainstormsData.data ?? localSessions;
  const [actionMessage, setActionMessage] = useState<string | undefined>();
  const initialPrompt = searchParams.get("prompt") ?? "";
  const initialScope = (searchParams.get("scope") as BrainstormScope | null) ?? "feature";
  const initialMode = (searchParams.get("mode") as BrainstormMode | null) ?? "diverge";
  const [title, setTitle] = useState(searchParams.get("title") ?? "");
  const [prompt, setPrompt] = useState(initialPrompt);
  const [scope, setScope] = useState<BrainstormScope>(initialScope);
  const [mode, setMode] = useState<BrainstormMode>(initialMode);
  const [query, setQuery] = useState("");
  const [ideaAngleFilter, setIdeaAngleFilter] = useState("all");
  const [ideaImpactFilter, setIdeaImpactFilter] = useState("all");
  const [ideaStatusFilter, setIdeaStatusFilter] = useState("all");
  const [selectedSessionId, setSelectedSessionId] = useState(searchParams.get("sessionId") ?? sessions[0]?.id ?? "");

  const selectedSession = sessions.find((session) => session.id === selectedSessionId) ?? sessions[0];
  const filteredSessions = sessions.filter((session) =>
    `${session.title} ${session.prompt} ${session.scope} ${session.mode}`.toLowerCase().includes(query.toLowerCase()),
  );
  const sessionSummary = selectedSession ? summarizeBrainstorm(selectedSession) : undefined;
  const selectedIdeas = selectedSession?.ideas.filter((idea) => selectedSession.selectedIdeaIds.includes(idea.id)) ?? [];
  const ideaMatchesFilters = (idea: BrainstormIdea) =>
    (ideaAngleFilter === "all" || idea.angle === ideaAngleFilter) &&
    (ideaImpactFilter === "all" || idea.impact === ideaImpactFilter) &&
    (ideaStatusFilter === "all" || (ideaStatusFilter === "selected" ? selectedSession?.selectedIdeaIds.includes(idea.id) : idea.status === ideaStatusFilter));
  const filteredIdeas = selectedSession?.ideas.filter(ideaMatchesFilters) ?? [];
  const filteredSelectedIdeas = selectedIdeas.filter(ideaMatchesFilters);
  const comparableSessions = sessions.filter((session) => session.id !== selectedSession?.id).slice(0, 4);
  const sharedAngleRows = selectedSession ? comparableSessions.map((session) => {
    const selectedAngles = new Set(selectedSession.ideas.map((idea) => idea.angle));
    const otherAngles = new Set(session.ideas.map((idea) => idea.angle));
    const overlap = [...selectedAngles].filter((angle) => otherAngles.has(angle));
    return { session, overlap, selectedCount: session.selectedIdeaIds.length, averageScore: summarizeBrainstorm(session).averageScore };
  }) : [];

  useEffect(() => {
    if (!selectedSessionId && sessions[0]?.id) setSelectedSessionId(sessions[0].id);
  }, [selectedSessionId, sessions]);

  const projectName = project?.name ?? "Project";
  const canCreate = Boolean(project && (title.trim().length > 2 || prompt.trim().length > 8));

  const handleCreate = async () => {
    if (!project || !canCreate) return;
    const seed = {
      title: title.trim() || `Brainstorm voor ${project.name}`,
      prompt: prompt.trim() || title.trim(),
      scope,
      mode,
      targetEntityId: searchParams.get("targetEntityId") ?? undefined,
      targetEntityType: (searchParams.get("targetEntityType") as BrainstormSession["targetEntityType"] | null) ?? undefined,
    };

    try {
      if (isRealMode) {
        const previewSession = createBrainstormSession(project, seed, "manual");
        const created = (await realClient.brainstorms.createBrainstorm(project.id, toBrainstormPayload(previewSession))).data;
        setSelectedSessionId(created.id);
        brainstormsData.reload();
        setActionMessage("Brainstorm opgeslagen in de backenddatabase.");
      } else {
        const session = createBrainstorm(project.id, seed);
        if (session) setSelectedSessionId(session.id);
        setActionMessage("Brainstorm opgeslagen in het lokale projectgeheugen.");
      }
      setTitle("");
      setPrompt("");
    } catch (error) {
      setActionMessage(getUserFacingError(error, "Brainstorm maken is mislukt."));
    }
  };

  const patchSession = async (session: BrainstormSession) => {
    if (!project) return;
    if (isRealMode) {
      try {
        await realClient.brainstorms.updateBrainstorm(project.id, session.id, toBrainstormPayload(session));
        brainstormsData.reload();
        setActionMessage("Wijzigingen aan de brainstorm opgeslagen in de database.");
      } catch (error) {
        setActionMessage(getUserFacingError(error, "Wijzigingen aan de brainstorm opslaan is mislukt."));
      }
      return;
    }
    updateBrainstorm(project.id, session);
  };

  const toggleIdea = (ideaId: string) => {
    if (!selectedSession) return;
    const selected = new Set(selectedSession.selectedIdeaIds);
    if (selected.has(ideaId)) selected.delete(ideaId);
    else selected.add(ideaId);
    void patchSession({
      ...selectedSession,
      status: selected.size ? "shortlisted" : "exploring",
      selectedIdeaIds: Array.from(selected),
      ideas: selectedSession.ideas.map((idea) =>
        idea.id === ideaId
          ? { ...idea, status: selected.has(ideaId) ? "selected" : "raw" }
          : idea,
      ),
    });
  };

  const convertInRealMode = async (target: "feature" | "documentation" | "context_pack" | "blueprint_node" | "initiative", fallbackRoute: string) => {
    if (!project || !selectedSession) return;
    try {
      const result = await realClient.brainstorms.convertBrainstorm(project.id, selectedSession.id, target);
      setActionMessage(result.data.message);
      await brainstormsData.reload();
      navigate(result.data.targetRoute ?? fallbackRoute);
    } catch (error) {
      setActionMessage(getUserFacingError(error, "Brainstorm omzetten is mislukt."));
    }
  };

  const convertSelected = () => {
    if (!project || !selectedSession) return;
    if (isRealMode) {
      void convertInRealMode("feature", `/projects/${project.id}/features`);
      return;
    }
    convertBrainstormToFeature(project.id, selectedSession.id);
    navigate(`/projects/${project.id}/features`);
  };

  const convertDocumentation = () => {
    if (!project || !selectedSession) return;
    if (isRealMode) {
      void convertInRealMode("documentation", `/projects/${project.id}/documentation`);
      return;
    }
    convertBrainstormToDocumentation(project.id, selectedSession.id);
    navigate(`/projects/${project.id}/documentation`);
  };

  const convertContext = () => {
    if (!project || !selectedSession) return;
    if (isRealMode) {
      void convertInRealMode("context_pack", `/projects/${project.id}/context-packs`);
      return;
    }
    convertBrainstormToContextPack(project.id, selectedSession.id);
    navigate(`/projects/${project.id}/context-packs`);
  };

  const convertBlueprint = () => {
    if (!project || !selectedSession) return;
    if (isRealMode) {
      void convertInRealMode("blueprint_node", `/projects/${project.id}/blueprint?brainstormId=${selectedSession.id}`);
      return;
    }
    convertBrainstormToBlueprintSeed(project.id, selectedSession.id);
    navigate(`/projects/${project.id}/blueprint?brainstormId=${selectedSession.id}`);
  };

  const convertInitiative = () => {
    if (!project || !selectedSession) return;
    if (isRealMode) {
      void convertInRealMode("initiative", `/projects/${project.id}/initiatives`);
      return;
    }
    convertBrainstormToInitiative(project.id, selectedSession.id);
    navigate(`/projects/${project.id}/initiatives`);
  };

  const openProjectSetupPrefill = () => {
    if (!selectedSession) return;
    const params = new URLSearchParams({
      source: "brainstorm",
      name: selectedSession.title,
      description: selectedSession.prompt,
      primaryGoal: selectedSession.ideas.find((idea) => selectedSession.selectedIdeaIds.includes(idea.id))?.title ?? selectedSession.title,
      firstSlice: selectedSession.ideas.find((idea) => selectedSession.selectedIdeaIds.includes(idea.id))?.nextStep ?? "Bouw het kleinste beoordeelbare deel uit deze brainstorm.",
    });
    navigate(`/projects/new?${params.toString()}`);
  };

  const markdown = useMemo(() => selectedSession ? createBrainstormMarkdown(selectedSession) : "", [selectedSession]);
  const projectDraftMarkdown = useMemo(() => selectedSession ? createProjectDraftFromBrainstorm(selectedSession) : "", [selectedSession]);
  const roadmapMarkdown = useMemo(() => selectedSession ? createBrainstormRoadmapMarkdown(selectedSession) : "", [selectedSession]);
  const graphSummary = useMemo(() => selectedSession ? createBrainstormIdeaGraphSummary(selectedSession) : undefined, [selectedSession]);

  if (!project) {
    return <EmptyState icon={BrainCircuit} title="Geen project gekozen" description="Open of maak een project voordat je een brainstorm start." action={{ label: "Projecten openen", onClick: () => navigate("/projects") }} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Brainstorm"
        subtitle="Verken ideeën, groepeer opties en zet de beste uitkomsten om in project- of functiewerk dat eerst beoordeeld wordt."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button className="gap-2" onClick={handleCreate} disabled={!canCreate}>
              <WandSparkles size={14} /> Brainstorm starten
            </Button>
            <Button variant="outline" className="gap-2" onClick={() => navigate(`/projects/${project.id}/review-queue`)}>
              <CheckCircle2 size={14} /> Beoordelingen openen
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-2 rounded-2xl border bg-muted/30 p-3 text-sm text-muted-foreground">
        <Badge variant={isRealMode ? "default" : "outline"}>{isRealMode ? "Brainstorm met database" : "Lokale brainstorm"}</Badge>
        {brainstormsData.isLoading ? <span>Brainstormgeheugen laden...</span> : <span>{sessions.length} opgeslagen sessies beschikbaar.</span>}
        {brainstormsData.error ? <span className="text-destructive">{brainstormsData.error.message}</span> : null}
        {selectedSession ? <span>Actief: {valueLabel(selectedSession.status)}</span> : null}
        {actionMessage ? <span>{actionMessage}</span> : null}
      </div>

      <section className="grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
        <Card className="">
          <CardHeader>
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="gap-2"><BrainCircuit size={14} /> Extra rekenkracht</Badge>
              <Badge variant="outline">{projectName}</Badge>
            </div>
            <CardTitle>Een gestructureerde brainstorm starten</CardTitle>
            <CardDescription>
              Gebruik dit voor volledige projectideeën, functieconcepten, specifieke UX-onderdelen, architectuuralternatieven of documentatiestrategie.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="brainstorm-title">Titel van het idee</Label>
                <Input id="brainstorm-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="bv. Ultieme bouwer van ontwerpdocumentatie" />
              </div>
              <div className="grid gap-2">
                <Label>Bereik</Label>
                <Select value={scope} onValueChange={(value) => setScope(value as BrainstormScope)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {brainstormScopeOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-3 md:grid-cols-[1fr_260px]">
              <div className="grid gap-2">
                <Label htmlFor="brainstorm-prompt">Wat moet de brainstorm verkennen?</Label>
                <Textarea id="brainstorm-prompt" value={prompt} onChange={(event) => setPrompt(event.target.value)} className="min-h-36" placeholder="Beschrijf het ruwe idee, probleem, de functie, het project of het onzekere onderdeel. Meer context geeft betere clusters en omzetkandidaten." />
              </div>
              <div className="grid gap-2">
                <Label>Modus</Label>
                <Select value={mode} onValueChange={(value) => setMode(value as BrainstormMode)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {brainstormModeOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
                  </SelectContent>
                </Select>
                <div className="pb-tile p-3 text-xs text-muted-foreground">
                  {brainstormModeOptions.find((option) => option.value === mode)?.description}
                </div>
              </div>
            </div>
            <div className="pb-tile p-3">
              <p className="text-sm font-semibold">Brainstormsjablonen</p>
              <p className="mt-1 text-xs text-muted-foreground">Start sneller met een gerichte denkmodus.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {[
                  ["Nieuw project", "project", "diverge", "Verken een nieuw projectidee vanuit meerdere invalshoeken."],
                  ["Volgende functie", "feature", "implementation", "Vind het kleinste waardevolle functiedeel."],
                  ["Architectuurrisico", "architecture", "stress-test", "Test de architectuur grondig en vind zwakke plekken."],
                  ["Ontbrekende documentatie", "documentation", "structure", "Vind ontbrekende of verouderde documentatie."],
                ].map(([label, nextScope, nextMode, nextPrompt]) => (
                  <Button
                    key={label}
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setTitle(label);
                      setScope(nextScope as BrainstormScope);
                      setMode(nextMode as BrainstormMode);
                      setPrompt(nextPrompt);
                    }}
                  >
                    {label}
                  </Button>
                ))}
              </div>
            </div>

          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Brainstormgeheugen</CardTitle>
            <CardDescription>Opgeslagen sessies kunnen later projecten, functies, blauwdrukdocumenten of beoordelingsitems worden.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-3 text-sm">
              <div className="pb-tile p-3"><p className="text-muted-foreground">Sessies</p><p className="text-2xl font-semibold">{sessions.length}</p></div>
              <div className="pb-tile p-3"><p className="text-muted-foreground">Gekozen ideeën</p><p className="text-2xl font-semibold">{sessions.reduce((total, session) => total + session.selectedIdeaIds.length, 0)}</p></div>
              <div className="pb-tile p-3"><p className="text-muted-foreground">Omgezet</p><p className="text-2xl font-semibold">{sessions.filter((session) => session.status === "converted").length}</p></div>
            </div>
            <div className="pb-tile p-4">
              <div className="flex items-start gap-3">
                <Sparkles className="mt-1 text-primary" size={18} />
                <div>
                  <p className="font-semibold">Hoe het in ProjectBrain past</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Brainstorms zijn geen vastgestelde projectkennis. Ze vormen een verkenningslaag die kandidaten voor functies, documentatie, contextpakketten of nieuwe projecten maakt die eerst beoordeeld worden.
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-4 lg:grid-cols-[340px_1fr]">
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Opgeslagen brainstorms</CardTitle>
            <CardDescription>Doorzoek eerdere verkenningssessies en open ze opnieuw.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="relative">
              <Search className="absolute left-3 top-3 text-muted-foreground" size={15} />
              <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Brainstorms zoeken" className="pl-9" />
            </div>
            {filteredSessions.length === 0 ? (
              <EmptyState icon={Lightbulb} title="Nog geen brainstorms" description="Start hierboven de eerste sessie om herbruikbaar ideeëngeheugen op te bouwen." />
            ) : (
              <div className="space-y-2">
                {filteredSessions.map((session) => (
                  <button
                    type="button"
                    key={session.id}
                    onClick={() => setSelectedSessionId(session.id)}
                    className={`w-full rounded-xl border p-3 text-left transition-colors ${selectedSession?.id === session.id ? "border-primary bg-primary/5" : "hover:bg-muted/50"}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold">{session.title}</p>
                        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{session.prompt}</p>
                      </div>
                      <Badge variant="outline">{session.status}</Badge>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1">
                      <Badge variant="secondary">{session.scope}</Badge>
                      <Badge variant="secondary">{session.mode}</Badge>
                      <Badge variant="secondary">{session.ideas.length} ideeën</Badge>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {selectedSession ? (
          <Tabs defaultValue="ideas" className="space-y-4">
            <div className="flex flex-col gap-3 rounded-2xl border bg-background p-4 md:flex-row md:items-center md:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className="gap-2"><Target size={14} /> {selectedSession.scope}</Badge>
                  <Badge variant="outline">{selectedSession.mode}</Badge>
                  <Badge variant="outline">gem. {sessionSummary?.averageScore ?? 0}/100</Badge>
                </div>
                <h2 className="mt-2 text-xl font-semibold">{selectedSession.title}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{selectedSession.contextSummary}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" className="gap-2" onClick={() => navigator.clipboard.writeText(markdown)}><Copy size={14} /> Kopiëren</Button>
                <Button variant="outline" className="gap-2" onClick={() => downloadTextFile(`${selectedSession.id}.md`, markdown)}><Download size={14} /> Exporteren</Button>
                <Button variant="outline" className="gap-2" onClick={openProjectSetupPrefill}><Rocket size={14} /> Nieuw project instellen</Button>
                <Button className="gap-2" onClick={convertSelected} disabled={selectedSession.status === "converted"}><ArrowRight size={14} /> Omzetten naar functie</Button>
              </div>
            </div>

            <TabsList className="grid w-full grid-cols-4 lg:grid-cols-8">
              <TabsTrigger value="ideas">Ideeën</TabsTrigger>
              <TabsTrigger value="clusters">Clusters</TabsTrigger>
              <TabsTrigger value="graph">Ideeëngrafiek</TabsTrigger>
              <TabsTrigger value="history">Geschiedenis</TabsTrigger>
              <TabsTrigger value="compare">Vergelijken</TabsTrigger>
              <TabsTrigger value="outcomes">Uitkomsten</TabsTrigger>
              <TabsTrigger value="conversions">Omzetten</TabsTrigger>
              <TabsTrigger value="markdown">Markdown</TabsTrigger>
            </TabsList>

            <TabsContent value="ideas" className="space-y-3">
              <Card>
                <CardContent className="grid gap-3 p-4 md:grid-cols-4">
                  <div>
                    <Label>Invalshoek</Label>
                    <Select value={ideaAngleFilter} onValueChange={setIdeaAngleFilter}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Alle invalshoeken</SelectItem>
                        {Object.keys(angleClass).map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Impact</Label>
                    <Select value={ideaImpactFilter} onValueChange={setIdeaImpactFilter}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Alle impact</SelectItem>
                        <SelectItem value="high">Hoog</SelectItem>
                        <SelectItem value="medium">Middel</SelectItem>
                        <SelectItem value="low">Laag</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Status</Label>
                    <Select value={ideaStatusFilter} onValueChange={setIdeaStatusFilter}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Alle statussen</SelectItem>
                        <SelectItem value="selected">Gekozen</SelectItem>
                        <SelectItem value="promising">Veelbelovend</SelectItem>
                        <SelectItem value="raw">Ruw</SelectItem>
                        <SelectItem value="converted">Omgezet</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex items-end">
                    <Button variant="outline" className="w-full" onClick={() => { setIdeaAngleFilter("all"); setIdeaImpactFilter("all"); setIdeaStatusFilter("all"); }}>Filters herstellen</Button>
                  </div>
                </CardContent>
              </Card>
              {filteredIdeas.length === 0 ? <EmptyState icon={Search} title="Geen ideeën voldoen aan deze filters" description="Herstel de filters of kies een andere brainstormsessie." /> : null}
              {filteredIdeas.map((idea) => (
                <Card key={idea.id} className={selectedSession.selectedIdeaIds.includes(idea.id) ? "border-primary" : undefined}>
                  <CardContent className="p-4">
                    <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge className={angleClass[idea.angle]} variant="outline">{idea.angle}</Badge>
                          <Badge variant="secondary">score {idea.score}</Badge>
                          <Badge variant="secondary">{idea.impact} impact</Badge>
                          <Badge variant="secondary">{idea.effort} inspanning</Badge>
                        </div>
                        <h3 className="font-semibold">{idea.title}</h3>
                        <p className="text-sm text-muted-foreground">{idea.description}</p>
                        <p className="text-xs text-muted-foreground"><strong>Volgende:</strong> {idea.nextStep}</p>
                      </div>
                      <Button variant={selectedSession.selectedIdeaIds.includes(idea.id) ? "default" : "outline"} size="sm" onClick={() => toggleIdea(idea.id)}>
                        {selectedSession.selectedIdeaIds.includes(idea.id) ? "Selected" : "Select"}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </TabsContent>

            <TabsContent value="clusters" className="grid gap-3 md:grid-cols-2">
              {selectedSession.clusters.map((cluster) => (
                <Card key={cluster.id}>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base"><Network size={16} /> {cluster.title}</CardTitle>
                    <CardDescription>{cluster.summary}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm">
                    <p><strong>Ideeën:</strong> {cluster.ideaIds.length}</p>
                    <p className="text-muted-foreground">{cluster.recommendedAction}</p>
                  </CardContent>
                </Card>
              ))}
            </TabsContent>


            <TabsContent value="graph" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2"><Network size={16} /> Ideeëngrafiek</CardTitle>
                  <CardDescription>Volg hoe ruwe ideeën clusteren tot mogelijke uitkomsten voordat iets vastgestelde projectkennis wordt.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="pb-tile flex flex-wrap gap-2 p-3 text-sm text-muted-foreground">
                    <span>De grafiekfilters volgen het tabblad Ideeën:</span>
                    <Badge variant="outline">invalshoek: {ideaAngleFilter}</Badge>
                    <Badge variant="outline">impact: {ideaImpactFilter}</Badge>
                    <Badge variant="outline">status: {ideaStatusFilter}</Badge>
                  </div>
                  <div className="grid gap-3 lg:grid-cols-3">
                    <div className="space-y-3 rounded-2xl border bg-muted/20 p-3">
                      <p className="text-xs font-semibold text-muted-foreground">Gekozen signalen</p>
                      {filteredSelectedIdeas.length === 0 ? <p className="text-sm text-muted-foreground">Geen gekozen ideeën voldoen aan de huidige filters.</p> : filteredSelectedIdeas.map((idea) => (
                        <div key={idea.id} className="pb-tile p-3">
                          <Badge className={angleClass[idea.angle]} variant="outline">{idea.angle}</Badge>
                          <p className="mt-2 text-sm font-semibold">{idea.title}</p>
                          <p className="text-xs text-muted-foreground">score {idea.score} • {idea.impact} impact</p>
                        </div>
                      ))}
                    </div>
                    <div className="space-y-3 rounded-2xl border bg-muted/20 p-3">
                      <p className="text-xs font-semibold text-muted-foreground">Clusters</p>
                      {selectedSession.clusters.map((cluster) => (
                        <div key={cluster.id} className="pb-tile p-3">
                          <p className="text-sm font-semibold">{cluster.title}</p>
                          <p className="mt-1 text-xs text-muted-foreground">{cluster.ideaIds.filter((ideaId) => selectedSession.selectedIdeaIds.includes(ideaId)).length} gekozen signalen voeden dit cluster.</p>
                          <p className="mt-2 text-xs text-muted-foreground">{cluster.recommendedAction}</p>
                        </div>
                      ))}
                    </div>
                    <div className="space-y-3 rounded-2xl border bg-muted/20 p-3">
                      <p className="text-xs font-semibold text-muted-foreground">Uitkomstroutes</p>
                      {selectedSession.outcomes.map((outcome) => (
                        <div key={outcome.id} className="pb-tile p-3">
                          <div className="flex flex-wrap gap-1"><Badge>{outcome.type}</Badge><Badge variant="outline">{outcome.conversionStatus}</Badge></div>
                          <p className="mt-2 text-sm font-semibold">{outcome.title}</p>
                          <p className="text-xs text-muted-foreground">{outcome.sourceIdeaIds.length} bronideeën</p>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-dashed p-4 text-sm text-muted-foreground">
                    Regel: brainstorms mogen vrij uiteenlopen, maar elke omzetting komt eerst in Beoordelingen, Documentatie, contextpakketten of de Blauwdruk terecht voordat het vastgestelde projectkennis wordt.
                  </div>
                </CardContent>
              </Card>
            </TabsContent>


            <TabsContent value="history" className="space-y-3">
              <Card>
                <CardHeader>
                  <CardTitle>Sessietijdlijn</CardTitle>
                  <CardDescription>Zie hoe dit idee van ruwe verkenning naar gekozen signalen en omzetkandidaten ging.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {[
                    { label: "Gemaakt", value: new Date(selectedSession.createdAt).toLocaleString(), detail: selectedSession.generatedBy },
                    { label: "Laatst bijgewerkt", value: new Date(selectedSession.updatedAt).toLocaleString(), detail: selectedSession.status },
                    { label: "Gekozen signalen", value: `${selectedSession.selectedIdeaIds.length} ideas`, detail: graphSummary?.selectedAngles.join(", ") || "Geen gekozen invalshoeken" },
                    { label: "Omgezette uitkomsten", value: `${graphSummary?.convertedOutcomes.length ?? 0} outcomes`, detail: graphSummary?.convertedOutcomes.map((item) => item.title).join(", ") || "Nog niets omgezet" },
                  ].map((item, index) => (
                    <div key={item.label} className="pb-tile flex gap-3 p-3">
                      <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">{index + 1}</div>
                      <div>
                        <p className="font-medium">{item.label}: {item.value}</p>
                        <p className="text-sm text-muted-foreground">{item.detail}</p>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Voorbeeld van de roadmap</CardTitle>
                  <CardDescription>Kopieer dit wanneer een brainstorm een plannings- of opdrachtdocument moet worden.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <pre className="max-h-80 overflow-auto rounded-xl bg-slate-950 p-4 text-xs text-slate-100">{roadmapMarkdown}</pre>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" className="gap-2" onClick={() => navigator.clipboard.writeText(roadmapMarkdown)}><Copy size={14} /> Roadmap kopiëren</Button>
                    <Button variant="outline" className="gap-2" onClick={() => downloadTextFile(`${selectedSession.id}-roadmap.md`, roadmapMarkdown)}><Download size={14} /> Roadmap exporteren</Button>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>



            <TabsContent value="compare" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Sessievergelijking</CardTitle>
                  <CardDescription>Vergelijk deze brainstorm met recente sessies om terugkerende invalshoeken, herbruikbare signalen en roadmapconvergentie te vinden.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {sharedAngleRows.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Nog geen andere sessies om mee te vergelijken. Start enkele brainstorms om convergentiepatronen te zien.</p>
                  ) : sharedAngleRows.map(({ session, overlap, selectedCount, averageScore }) => (
                    <div key={session.id} className="pb-tile p-3">
                      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                        <div>
                          <p className="font-medium">{session.title}</p>
                          <p className="text-sm text-muted-foreground">{session.scope} · {session.mode} · {selectedCount} gekozen signalen</p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Badge variant="outline">gem. {averageScore}/100</Badge>
                          <Badge variant={overlap.length ? "default" : "outline"}>{overlap.length} gedeelde {overlap.length === 1 ? "invalshoek" : "invalshoeken"}</Badge>
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {overlap.length ? overlap.map((angle) => <Badge key={angle} className={angleClass[angle as BrainstormIdea["angle"]]} variant="outline">{angle}</Badge>) : <span className="text-xs text-muted-foreground">Geen gedeelde invalshoeken met de gekozen brainstorm.</span>}
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Aanbeveling voor convergentie</CardTitle>
                  <CardDescription>Gebruik terugkerende invalshoeken als kandidaten voor roadmapopdrachten, contextpakketten of blauwdrukknooppunten.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-sm text-muted-foreground">
                  <p>Als dezelfde invalshoeken in meerdere brainstorms voorkomen, behandelt ProjectBrain ze als sterkere strategische signalen. Zet ze om via Beoordelingen voordat je ze aan vastgestelde projectkennis toevoegt.</p>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" onClick={convertInitiative} disabled={!selectedSession || selectedSession.status === "converted"}>
                      <Flag size={14} className="mr-2" /> Huidige signalen samenvoegen in opdracht
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/initiatives`)}>Opdrachten openen</Button>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="outcomes" className="space-y-3">
              {selectedSession.outcomes.map((outcome) => (
                <Card key={outcome.id}>
                  <CardContent className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
                    <div>
                      <div className="flex flex-wrap gap-2"><Badge>{outcome.type}</Badge><Badge variant="outline">{outcome.conversionStatus}</Badge></div>
                      <h3 className="mt-2 font-semibold">{outcome.title}</h3>
                      <p className="text-sm text-muted-foreground">{outcome.summary}</p>
                    </div>
                    {outcome.targetRoute ? (
                      <Button variant="outline" onClick={() => navigate(outcome.targetRoute ?? "#")}>Doel openen</Button>
                    ) : (
                      <Button onClick={() => {
                        if (outcome.type === "project_candidate") openProjectSetupPrefill();
                        else if (outcome.type === "documentation_candidate") convertDocumentation();
                        else if (outcome.type === "context_pack_seed") convertContext();
                        else if (outcome.type === "implementation_slice") convertBlueprint();
                        else if (outcome.type === "initiative_candidate") convertInitiative();
                        else convertSelected();
                      }}>Omzetten</Button>
                    )}
                  </CardContent>
                </Card>
              ))}
            </TabsContent>

            <TabsContent value="conversions" className="grid gap-3 md:grid-cols-2">
              <Card className="md:col-span-2">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base"><CheckCircle2 size={16} /> Omzetting met beoordelingspoort</CardTitle>
                  <CardDescription>Omzettingen maken eerst kandidaten en beoordelingsitems. Een beoordelingsitem van Brainstorm accepteren in databasemodus maakt nu ook vastgestelde projectkennis aan.</CardDescription>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base"><Rocket size={16} /> Kandidaat voor nieuw project</CardTitle>
                  <CardDescription>Gebruik deze brainstorm als vooraf ingevulde invoer voor de projectinstelling.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm text-muted-foreground">Het best voor grote ideeën die een eigen ProjectBrain-werkruimte moeten worden.</p>
                  <Button className="w-full gap-2" onClick={openProjectSetupPrefill}><Rocket size={14} /> Projectinstelling openen</Button>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base"><ArrowRight size={16} /> Kandidaat voor functie</CardTitle>
                  <CardDescription>Maak een functie met taken en een voorgestelde beslissing die eerst beoordeeld wordt.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm text-muted-foreground">Het best wanneer het idee als uitvoeringswerk binnen dit project hoort.</p>
                  <Button className="w-full gap-2" onClick={convertSelected} disabled={selectedSession.status === "converted"}><ArrowRight size={14} /> Omzetten naar functie</Button>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base"><FileText size={16} /> Startpunt voor documentatie</CardTitle>
                  <CardDescription>Stuur het idee naar Documentatie en Beoordelingen.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm text-muted-foreground">Het best wanneer de brainstorm blijvend ontwerp- of specificatiemateriaal moet worden.</p>
                  <Button className="w-full gap-2" onClick={convertDocumentation}><FileText size={14} /> Omzetten naar documentatie</Button>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base"><BrainCircuit size={16} /> Startpunt voor contextpakket</CardTitle>
                  <CardDescription>Verpak gekozen ideeën als herbruikbare context voor prompts en overdrachten.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm text-muted-foreground">Het best wanneer het idee toekomstig AI- of Codex-werk moet beïnvloeden zonder al vastgestelde projectkennis te zijn.</p>
                  <Button className="w-full gap-2" onClick={convertContext}><BrainCircuit size={14} /> Omzetten naar context</Button>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base"><Flag size={16} /> Roadmapopdracht</CardTitle>
                  <CardDescription>Voeg gekozen uitkomsten samen tot een opdracht op roadmapniveau.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm text-muted-foreground">Het best wanneer meerdere ideeën toekomstige functies, documentatie en leveringswerk moeten afstemmen.</p>
                  <Button className="w-full gap-2" onClick={convertInitiative}><Flag size={14} /> Samenvoegen in opdracht</Button>
                </CardContent>
              </Card>
              <Card className="md:col-span-2">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base"><Layers size={16} /> Kandidaat voor blauwdrukknooppunt</CardTitle>
                  <CardDescription>Zet de brainstorm in de wachtrij als kandidaat voor een knooppunt in de ontwerpdocumentatie.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm text-muted-foreground">Het best wanneer het idee deel moet worden van de documentatiegrafiek van de Blauwdruk.</p>
                  <Button className="gap-2" onClick={convertBlueprint}><Layers size={14} /> In wachtrij zetten als blauwdrukstart</Button>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="markdown">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2"><FileText size={16} /> Export van brainstorm</CardTitle>
                  <CardDescription>Gebruik dit als repositorydocumentatie, contextmateriaal of invoer voor een AI-overdracht.</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="mb-3 flex flex-wrap gap-2">
                    <Button variant="outline" size="sm" onClick={() => navigator.clipboard.writeText(projectDraftMarkdown)}>Projectconcept kopiëren</Button>
                    <Button variant="outline" size="sm" onClick={() => downloadTextFile(`${selectedSession.id}-project-candidate.md`, projectDraftMarkdown)}>Projectkandidaat exporteren</Button>
                  </div>
                  <pre className="max-h-[560px] overflow-auto rounded-xl bg-muted p-4 text-xs leading-5 whitespace-pre-wrap">{markdown}</pre>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        ) : (
          <EmptyState icon={Rocket} title="Geen actieve brainstorm" description="Maak een sessie of kies een sjabloon om ideeën, clusters, uitkomsten en omzetacties te zien." action={{ label: "Sjabloon Volgende functie gebruiken", onClick: () => { setTitle("Volgende functie"); setScope("feature"); setMode("implementation"); setPrompt("Vind het kleinste waardevolle functiedeel en het veiligste beoordelingspad."); } }} />
        )}
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader><CardTitle className="text-base">Projectpad</CardTitle></CardHeader>
          <CardContent className="text-sm text-muted-foreground">Gebruik brainstorms op projectniveau om een nieuwe projectrichting te vormen of een briefing voor de Start-flow voor te bereiden.</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">Functiepad</CardTitle></CardHeader>
          <CardContent className="text-sm text-muted-foreground">Zet gekozen ideeën om in functiekandidaten met taken en een beoordelingsitem.</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">Documentatiepad</CardTitle></CardHeader>
          <CardContent className="text-sm text-muted-foreground">Exporteer brainstormmarkdown of gebruik uitkomsten als startpunt voor documenten van de Blauwdruk.</CardContent>
        </Card>
      </section>
    </div>
  );
};

export default BrainstormLab;
