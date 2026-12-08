"use client";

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
  ux: "bg-blue-500/10 text-blue-700 border-blue-500/20",
  technical: "bg-violet-500/10 text-violet-700 border-violet-500/20",
  risk: "bg-amber-500/10 text-amber-700 border-amber-500/20",
  growth: "bg-emerald-500/10 text-emerald-700 border-emerald-500/20",
  wildcard: "bg-fuchsia-500/10 text-fuchsia-700 border-fuchsia-500/20",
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
      title: title.trim() || `Brainstorm for ${project.name}`,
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
        setActionMessage("Brainstorm saved to the backend database.");
      } else {
        const session = createBrainstorm(project.id, seed);
        if (session) setSelectedSessionId(session.id);
        setActionMessage("Brainstorm saved to local project memory.");
      }
      setTitle("");
      setPrompt("");
    } catch (error) {
      setActionMessage(error instanceof Error ? error.message : "Could not create brainstorm.");
    }
  };

  const patchSession = async (session: BrainstormSession) => {
    if (!project) return;
    if (isRealMode) {
      try {
        await realClient.brainstorms.updateBrainstorm(project.id, session.id, toBrainstormPayload(session));
        brainstormsData.reload();
        setActionMessage("Brainstorm changes saved to database.");
      } catch (error) {
        setActionMessage(error instanceof Error ? error.message : "Could not save brainstorm changes.");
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
      setActionMessage(error instanceof Error ? error.message : "Could not convert brainstorm.");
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
      firstSlice: selectedSession.ideas.find((idea) => selectedSession.selectedIdeaIds.includes(idea.id))?.nextStep ?? "Build the smallest reviewable slice from this brainstorm.",
    });
    navigate(`/projects/new?${params.toString()}`);
  };

  const markdown = useMemo(() => selectedSession ? createBrainstormMarkdown(selectedSession) : "", [selectedSession]);
  const projectDraftMarkdown = useMemo(() => selectedSession ? createProjectDraftFromBrainstorm(selectedSession) : "", [selectedSession]);
  const roadmapMarkdown = useMemo(() => selectedSession ? createBrainstormRoadmapMarkdown(selectedSession) : "", [selectedSession]);
  const graphSummary = useMemo(() => selectedSession ? createBrainstormIdeaGraphSummary(selectedSession) : undefined, [selectedSession]);

  if (!project) {
    return <EmptyState icon={BrainCircuit} title="No project selected" description="Open or create a project before starting a brainstorm." action={{ label: "Open projects", onClick: () => navigate("/projects") }} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Brainstorm CPU"
        subtitle="Explore ideas, cluster options, and convert the best outcomes into review-gated project or feature work."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button className="gap-2" onClick={handleCreate} disabled={!canCreate}>
              <WandSparkles size={14} /> Run brainstorm
            </Button>
            <Button variant="outline" className="gap-2" onClick={() => navigate(`/projects/${project.id}/review-queue`)}>
              <CheckCircle2 size={14} /> Open Review Queue
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-2 rounded-2xl border bg-muted/30 p-3 text-sm text-muted-foreground">
        <Badge variant={isRealMode ? "default" : "outline"}>{isRealMode ? "Database-backed Brainstorm CPU" : "Local Brainstorm CPU"}</Badge>
        {brainstormsData.isLoading ? <span>Loading brainstorm memory...</span> : <span>{sessions.length} saved sessions available.</span>}
        {brainstormsData.error ? <span className="text-destructive">{brainstormsData.error.message}</span> : null}
        {selectedSession ? <span>Active: {selectedSession.status}</span> : null}
        {actionMessage ? <span>{actionMessage}</span> : null}
      </div>

      <section className="grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
        <Card className="border-l-4 border-l-primary">
          <CardHeader>
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="gap-2"><BrainCircuit size={14} /> Extra CPU</Badge>
              <Badge variant="outline">{projectName}</Badge>
            </div>
            <CardTitle>Start a structured brainstorm</CardTitle>
            <CardDescription>
              Use this for full project ideas, feature concepts, specific UX parts, architecture alternatives or documentation strategy.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="brainstorm-title">Idea title</Label>
                <Input id="brainstorm-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Ultimate design documentation builder" />
              </div>
              <div className="grid gap-2">
                <Label>Scope</Label>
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
                <Label htmlFor="brainstorm-prompt">What should the Brainstorm CPU explore?</Label>
                <Textarea id="brainstorm-prompt" value={prompt} onChange={(event) => setPrompt(event.target.value)} className="min-h-36" placeholder="Describe the rough idea, problem, feature, project or uncertain part. More context gives better clusters and conversion candidates." />
              </div>
              <div className="grid gap-2">
                <Label>Mode</Label>
                <Select value={mode} onValueChange={(value) => setMode(value as BrainstormMode)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {brainstormModeOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
                  </SelectContent>
                </Select>
                <div className="rounded-xl border bg-muted/30 p-3 text-xs text-muted-foreground">
                  {brainstormModeOptions.find((option) => option.value === mode)?.description}
                </div>
              </div>
            </div>
            <div className="rounded-xl border bg-muted/25 p-3">
              <p className="text-sm font-semibold">Brainstorm templates</p>
              <p className="mt-1 text-xs text-muted-foreground">Start faster with a focused thinking mode.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {[
                  ["New project", "project", "diverge", "Explore a new project idea from multiple angles."],
                  ["Next feature", "feature", "implementation", "Find the smallest valuable feature slice."],
                  ["Architecture risk", "architecture", "stress-test", "Stress-test architecture and identify weak spots."],
                  ["Missing docs", "documentation", "structure", "Find missing or stale documentation."],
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
            <CardTitle>Brainstorm memory</CardTitle>
            <CardDescription>Saved sessions can later become projects, features, blueprint docs or review items.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-3 text-sm">
              <div className="rounded-xl border p-3"><p className="text-muted-foreground">Sessions</p><p className="text-2xl font-semibold">{sessions.length}</p></div>
              <div className="rounded-xl border p-3"><p className="text-muted-foreground">Selected ideas</p><p className="text-2xl font-semibold">{sessions.reduce((total, session) => total + session.selectedIdeaIds.length, 0)}</p></div>
              <div className="rounded-xl border p-3"><p className="text-muted-foreground">Converted</p><p className="text-2xl font-semibold">{sessions.filter((session) => session.status === "converted").length}</p></div>
            </div>
            <div className="rounded-xl border bg-primary/5 p-4">
              <div className="flex items-start gap-3">
                <Sparkles className="mt-1 text-primary" size={18} />
                <div>
                  <p className="font-semibold">How it fits ProjectBrain</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Brainstorms are not accepted truth. They are an exploration layer that can create review-gated candidates for features, docs, context packs or new projects.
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
            <CardTitle>Saved brainstorms</CardTitle>
            <CardDescription>Search and reopen previous exploration sessions.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="relative">
              <Search className="absolute left-3 top-3 text-muted-foreground" size={15} />
              <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search brainstorms" className="pl-9" />
            </div>
            {filteredSessions.length === 0 ? (
              <EmptyState icon={Lightbulb} title="No brainstorms yet" description="Run the first session above to create reusable idea memory." />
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
                      <Badge variant="secondary">{session.ideas.length} ideas</Badge>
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
                  <Badge variant="outline">avg {sessionSummary?.averageScore ?? 0}/100</Badge>
                </div>
                <h2 className="mt-2 text-xl font-semibold">{selectedSession.title}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{selectedSession.contextSummary}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" className="gap-2" onClick={() => navigator.clipboard.writeText(markdown)}><Copy size={14} /> Copy</Button>
                <Button variant="outline" className="gap-2" onClick={() => downloadTextFile(`${selectedSession.id}.md`, markdown)}><Download size={14} /> Export</Button>
                <Button variant="outline" className="gap-2" onClick={openProjectSetupPrefill}><Rocket size={14} /> New project setup</Button>
                <Button className="gap-2" onClick={convertSelected} disabled={selectedSession.status === "converted"}><ArrowRight size={14} /> Convert to feature</Button>
              </div>
            </div>

            <TabsList className="grid w-full grid-cols-4 lg:grid-cols-8">
              <TabsTrigger value="ideas">Ideas</TabsTrigger>
              <TabsTrigger value="clusters">Clusters</TabsTrigger>
              <TabsTrigger value="graph">Idea graph</TabsTrigger>
              <TabsTrigger value="history">History</TabsTrigger>
              <TabsTrigger value="compare">Compare</TabsTrigger>
              <TabsTrigger value="outcomes">Outcomes</TabsTrigger>
              <TabsTrigger value="conversions">Convert</TabsTrigger>
              <TabsTrigger value="markdown">Markdown</TabsTrigger>
            </TabsList>

            <TabsContent value="ideas" className="space-y-3">
              <Card>
                <CardContent className="grid gap-3 p-4 md:grid-cols-4">
                  <div>
                    <Label>Angle</Label>
                    <Select value={ideaAngleFilter} onValueChange={setIdeaAngleFilter}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All angles</SelectItem>
                        {Object.keys(angleClass).map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Impact</Label>
                    <Select value={ideaImpactFilter} onValueChange={setIdeaImpactFilter}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All impact</SelectItem>
                        <SelectItem value="high">High</SelectItem>
                        <SelectItem value="medium">Medium</SelectItem>
                        <SelectItem value="low">Low</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Status</Label>
                    <Select value={ideaStatusFilter} onValueChange={setIdeaStatusFilter}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All status</SelectItem>
                        <SelectItem value="selected">Selected</SelectItem>
                        <SelectItem value="promising">Promising</SelectItem>
                        <SelectItem value="raw">Raw</SelectItem>
                        <SelectItem value="converted">Converted</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex items-end">
                    <Button variant="outline" className="w-full" onClick={() => { setIdeaAngleFilter("all"); setIdeaImpactFilter("all"); setIdeaStatusFilter("all"); }}>Reset filters</Button>
                  </div>
                </CardContent>
              </Card>
              {filteredIdeas.length === 0 ? <EmptyState icon={Search} title="No ideas match these filters" description="Reset filters or select another brainstorm session." /> : null}
              {filteredIdeas.map((idea) => (
                <Card key={idea.id} className={selectedSession.selectedIdeaIds.includes(idea.id) ? "border-primary" : undefined}>
                  <CardContent className="p-4">
                    <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge className={angleClass[idea.angle]} variant="outline">{idea.angle}</Badge>
                          <Badge variant="secondary">score {idea.score}</Badge>
                          <Badge variant="secondary">{idea.impact} impact</Badge>
                          <Badge variant="secondary">{idea.effort} effort</Badge>
                        </div>
                        <h3 className="font-semibold">{idea.title}</h3>
                        <p className="text-sm text-muted-foreground">{idea.description}</p>
                        <p className="text-xs text-muted-foreground"><strong>Next:</strong> {idea.nextStep}</p>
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
                    <p><strong>Ideas:</strong> {cluster.ideaIds.length}</p>
                    <p className="text-muted-foreground">{cluster.recommendedAction}</p>
                  </CardContent>
                </Card>
              ))}
            </TabsContent>


            <TabsContent value="graph" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2"><Network size={16} /> Idea graph</CardTitle>
                  <CardDescription>Trace how raw ideas cluster into candidate outcomes before anything becomes project truth.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex flex-wrap gap-2 rounded-xl border bg-muted/20 p-3 text-sm text-muted-foreground">
                    <span>Graph filters mirror the Ideas tab:</span>
                    <Badge variant="outline">angle: {ideaAngleFilter}</Badge>
                    <Badge variant="outline">impact: {ideaImpactFilter}</Badge>
                    <Badge variant="outline">status: {ideaStatusFilter}</Badge>
                  </div>
                  <div className="grid gap-3 lg:grid-cols-3">
                    <div className="space-y-3 rounded-2xl border bg-muted/20 p-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Selected signals</p>
                      {filteredSelectedIdeas.length === 0 ? <p className="text-sm text-muted-foreground">No selected ideas match the current filters.</p> : filteredSelectedIdeas.map((idea) => (
                        <div key={idea.id} className="rounded-xl border bg-background p-3">
                          <Badge className={angleClass[idea.angle]} variant="outline">{idea.angle}</Badge>
                          <p className="mt-2 text-sm font-semibold">{idea.title}</p>
                          <p className="text-xs text-muted-foreground">score {idea.score} • {idea.impact} impact</p>
                        </div>
                      ))}
                    </div>
                    <div className="space-y-3 rounded-2xl border bg-muted/20 p-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Clusters</p>
                      {selectedSession.clusters.map((cluster) => (
                        <div key={cluster.id} className="rounded-xl border bg-background p-3">
                          <p className="text-sm font-semibold">{cluster.title}</p>
                          <p className="mt-1 text-xs text-muted-foreground">{cluster.ideaIds.filter((ideaId) => selectedSession.selectedIdeaIds.includes(ideaId)).length} selected signals feed this cluster.</p>
                          <p className="mt-2 text-xs text-muted-foreground">{cluster.recommendedAction}</p>
                        </div>
                      ))}
                    </div>
                    <div className="space-y-3 rounded-2xl border bg-muted/20 p-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Outcome routes</p>
                      {selectedSession.outcomes.map((outcome) => (
                        <div key={outcome.id} className="rounded-xl border bg-background p-3">
                          <div className="flex flex-wrap gap-1"><Badge>{outcome.type}</Badge><Badge variant="outline">{outcome.conversionStatus}</Badge></div>
                          <p className="mt-2 text-sm font-semibold">{outcome.title}</p>
                          <p className="text-xs text-muted-foreground">{outcome.sourceIdeaIds.length} source ideas</p>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-dashed p-4 text-sm text-muted-foreground">
                    Flow rule: brainstorms are allowed to diverge freely, but every conversion still lands in Review Queue, Documentation Hub, Context Packs or Blueprint Engine before becoming accepted truth.
                  </div>
                </CardContent>
              </Card>
            </TabsContent>


            <TabsContent value="history" className="space-y-3">
              <Card>
                <CardHeader>
                  <CardTitle>Session timeline</CardTitle>
                  <CardDescription>See how this idea moved from raw exploration to selected signals and conversion candidates.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {[
                    { label: "Created", value: new Date(selectedSession.createdAt).toLocaleString(), detail: selectedSession.generatedBy },
                    { label: "Last updated", value: new Date(selectedSession.updatedAt).toLocaleString(), detail: selectedSession.status },
                    { label: "Selected signals", value: `${selectedSession.selectedIdeaIds.length} ideas`, detail: graphSummary?.selectedAngles.join(", ") || "No selected angles" },
                    { label: "Converted outcomes", value: `${graphSummary?.convertedOutcomes.length ?? 0} outcomes`, detail: graphSummary?.convertedOutcomes.map((item) => item.title).join(", ") || "Nothing converted yet" },
                  ].map((item, index) => (
                    <div key={item.label} className="flex gap-3 rounded-xl border p-3">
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
                  <CardTitle>Roadmap preview</CardTitle>
                  <CardDescription>Copy this when a brainstorm should become a planning or initiative artifact.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <pre className="max-h-80 overflow-auto rounded-xl bg-slate-950 p-4 text-xs text-slate-100">{roadmapMarkdown}</pre>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" className="gap-2" onClick={() => navigator.clipboard.writeText(roadmapMarkdown)}><Copy size={14} /> Copy roadmap</Button>
                    <Button variant="outline" className="gap-2" onClick={() => downloadTextFile(`${selectedSession.id}-roadmap.md`, roadmapMarkdown)}><Download size={14} /> Export roadmap</Button>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>



            <TabsContent value="compare" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Session comparison</CardTitle>
                  <CardDescription>Compare this brainstorm with recent sessions to find repeated angles, reusable signals and roadmap convergence.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {sharedAngleRows.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No other sessions to compare yet. Run a few brainstorms to see convergence patterns.</p>
                  ) : sharedAngleRows.map(({ session, overlap, selectedCount, averageScore }) => (
                    <div key={session.id} className="rounded-xl border p-3">
                      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                        <div>
                          <p className="font-medium">{session.title}</p>
                          <p className="text-sm text-muted-foreground">{session.scope} · {session.mode} · {selectedCount} selected signals</p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Badge variant="outline">avg {averageScore}/100</Badge>
                          <Badge variant={overlap.length ? "default" : "outline"}>{overlap.length} shared angle(s)</Badge>
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {overlap.length ? overlap.map((angle) => <Badge key={angle} className={angleClass[angle as BrainstormIdea["angle"]]} variant="outline">{angle}</Badge>) : <span className="text-xs text-muted-foreground">No shared angles with the selected brainstorm.</span>}
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Convergence recommendation</CardTitle>
                  <CardDescription>Use repeated angles as candidates for roadmap initiatives, context packs or Blueprint nodes.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-sm text-muted-foreground">
                  <p>If the same angles appear across multiple brainstorms, ProjectBrain should treat them as stronger strategic signals. Convert them through Review Queue before adding them to accepted truth.</p>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" onClick={convertInitiative} disabled={!selectedSession || selectedSession.status === "converted"}>
                      <Flag size={14} className="mr-2" /> Merge current signals into initiative
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/initiatives`)}>Open Initiatives</Button>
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
                      <Button variant="outline" onClick={() => navigate(outcome.targetRoute ?? "#")}>Open target</Button>
                    ) : (
                      <Button onClick={() => {
                        if (outcome.type === "project_candidate") openProjectSetupPrefill();
                        else if (outcome.type === "documentation_candidate") convertDocumentation();
                        else if (outcome.type === "context_pack_seed") convertContext();
                        else if (outcome.type === "implementation_slice") convertBlueprint();
                        else if (outcome.type === "initiative_candidate") convertInitiative();
                        else convertSelected();
                      }}>Convert</Button>
                    )}
                  </CardContent>
                </Card>
              ))}
            </TabsContent>

            <TabsContent value="conversions" className="grid gap-3 md:grid-cols-2">
              <Card className="border-l-4 border-l-primary md:col-span-2">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base"><CheckCircle2 size={16} /> Review-gated conversion pipeline</CardTitle>
                  <CardDescription>Conversions create candidates and review items first. Accepting a Brainstorm CPU review item in database mode now also materializes accepted truth.</CardDescription>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base"><Rocket size={16} /> New project candidate</CardTitle>
                  <CardDescription>Use this brainstorm as a prefilled project setup input.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm text-muted-foreground">Best for large ideas that should become their own ProjectBrain workspace.</p>
                  <Button className="w-full gap-2" onClick={openProjectSetupPrefill}><Rocket size={14} /> Open project setup</Button>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base"><ArrowRight size={16} /> Feature candidate</CardTitle>
                  <CardDescription>Create a review-gated feature with tasks and a proposed decision.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm text-muted-foreground">Best when the idea belongs inside this project as implementation work.</p>
                  <Button className="w-full gap-2" onClick={convertSelected} disabled={selectedSession.status === "converted"}><ArrowRight size={14} /> Convert to feature</Button>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base"><FileText size={16} /> Documentation seed</CardTitle>
                  <CardDescription>Send the idea into Documentation Hub and Review Queue.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm text-muted-foreground">Best when the brainstorm should become durable design/specification material.</p>
                  <Button className="w-full gap-2" onClick={convertDocumentation}><FileText size={14} /> Convert to docs</Button>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base"><BrainCircuit size={16} /> Context pack seed</CardTitle>
                  <CardDescription>Package selected ideas as reusable context for prompts and handoffs.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm text-muted-foreground">Best when the idea should influence future AI/Codex work without becoming accepted truth yet.</p>
                  <Button className="w-full gap-2" onClick={convertContext}><BrainCircuit size={14} /> Convert to context</Button>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base"><Flag size={16} /> Roadmap initiative</CardTitle>
                  <CardDescription>Merge selected outcomes into a roadmap-level initiative.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm text-muted-foreground">Best when several ideas should coordinate future features, docs, and delivery work.</p>
                  <Button className="w-full gap-2" onClick={convertInitiative}><Flag size={14} /> Merge into initiative</Button>
                </CardContent>
              </Card>
              <Card className="md:col-span-2">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base"><Layers size={16} /> Blueprint node candidate</CardTitle>
                  <CardDescription>Queue the brainstorm as a design-documentation node candidate.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm text-muted-foreground">Best when the idea should become part of the Blueprint Engine documentation graph.</p>
                  <Button className="gap-2" onClick={convertBlueprint}><Layers size={14} /> Queue as blueprint seed</Button>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="markdown">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2"><FileText size={16} /> Brainstorm export</CardTitle>
                  <CardDescription>Use this as repo docs, context material, or AI handoff input.</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="mb-3 flex flex-wrap gap-2">
                    <Button variant="outline" size="sm" onClick={() => navigator.clipboard.writeText(projectDraftMarkdown)}>Copy project draft</Button>
                    <Button variant="outline" size="sm" onClick={() => downloadTextFile(`${selectedSession.id}-project-candidate.md`, projectDraftMarkdown)}>Export project candidate</Button>
                  </div>
                  <pre className="max-h-[560px] overflow-auto rounded-xl bg-muted p-4 text-xs leading-5 whitespace-pre-wrap">{markdown}</pre>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        ) : (
          <EmptyState icon={Rocket} title="No active brainstorm" description="Create a session or choose a template to see ideas, clusters, outcomes and conversion actions." action={{ label: "Use next feature template", onClick: () => { setTitle("Next feature"); setScope("feature"); setMode("implementation"); setPrompt("Find the smallest valuable feature slice and the safest review path."); } }} />
        )}
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader><CardTitle className="text-base">Project path</CardTitle></CardHeader>
          <CardContent className="text-sm text-muted-foreground">Use project-scope brainstorms to shape a new project direction or prepare a Start flow brief.</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">Feature path</CardTitle></CardHeader>
          <CardContent className="text-sm text-muted-foreground">Convert selected ideas into feature candidates with tasks and a review item.</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">Documentation path</CardTitle></CardHeader>
          <CardContent className="text-sm text-muted-foreground">Export brainstorm markdown or use outcomes as seeds for Blueprint Engine documents.</CardContent>
        </Card>
      </section>
    </div>
  );
};

export default BrainstormLab;
