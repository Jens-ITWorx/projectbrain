"use client";

import React, { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, CheckCircle2, FileCode2, FolderGit2, Loader2, Rocket, Settings2, Sparkles, Target } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Label, Textarea } from "@/components/ui";
import { Progress } from "@/components/ui/progress";
import { ApiError } from "@/shared/api/httpClient";
import { giteaApi } from "@/shared/api/giteaApi";
import { realClient } from "@/shared/api/realClient";
import { useProject } from "@/shared/contexts/ProjectContext";
import {
  createProjectFromFirstRunDraft,
  defaultFirstRunWizardDraft,
  documentationDepthOptions,
  getFirstRunWizardCompletion,
  getFirstRunWizardRecommendation,
  projectTypeOptions,
  type FirstRunWizardDraft,
} from "@/shared/lib/projectWizard";

const steps = [
  { id: "core", label: "Kern", description: "Wat is dit project en voor wie is het bedoeld?", icon: Sparkles },
  { id: "outcome", label: "Eerste resultaat", description: "Wat moet ProjectBrain als eerste helpen bereiken?", icon: Target },
  { id: "review", label: "Controleren", description: "Controleer de kern; ProjectBrain leidt de technische rest af.", icon: Rocket },
] as const;

type StepId = typeof steps[number]["id"];

const FirstRunProjectWizard = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { createProject, projects } = useProject();
  const initialDraft = useMemo<FirstRunWizardDraft>(() => ({
    ...defaultFirstRunWizardDraft,
    name: searchParams.get("name") ?? defaultFirstRunWizardDraft.name,
    description: searchParams.get("description") ?? defaultFirstRunWizardDraft.description,
    projectType: (searchParams.get("projectType") as FirstRunWizardDraft["projectType"] | null) ?? defaultFirstRunWizardDraft.projectType,
    documentationDepth: (searchParams.get("documentationDepth") as FirstRunWizardDraft["documentationDepth"] | null) ?? defaultFirstRunWizardDraft.documentationDepth,
    targetAudience: searchParams.get("targetAudience") ?? defaultFirstRunWizardDraft.targetAudience,
    primaryGoal: searchParams.get("primaryGoal") ?? defaultFirstRunWizardDraft.primaryGoal,
    firstSlice: searchParams.get("firstSlice") ?? defaultFirstRunWizardDraft.firstSlice,
    preferredStack: searchParams.get("preferredStack") ?? defaultFirstRunWizardDraft.preferredStack,
    repoPath: searchParams.get("repository") ?? searchParams.get("repoPath") ?? defaultFirstRunWizardDraft.repoPath,
  }), [searchParams]);
  const [draft, setDraft] = useState<FirstRunWizardDraft>(initialDraft);
  const [stepIndex, setStepIndex] = useState(0);
  const [isCreating, setIsCreating] = useState(false);
  const [creationError, setCreationError] = useState<string>();
  const [createdProjectId, setCreatedProjectId] = useState<string>();
  const [repositoryTransferMessage, setRepositoryTransferMessage] = useState<string>();

  const activeStep = steps[stepIndex];
  const recommendation = useMemo(() => getFirstRunWizardRecommendation(draft), [draft]);
  const completion = getFirstRunWizardCompletion(draft);
  const selectedRepository = searchParams.get("repository")?.trim();
  const repositoryAccessMode = searchParams.get("repositoryAccessMode") === "read_only" ? "read_only" : "read_write";
  const canContinueCore = Boolean(draft.name.trim() && draft.description.trim());
  const canContinueOutcome = Boolean(draft.primaryGoal.trim());
  const canCreate = completion.canCreate;

  const patchDraft = (patch: Partial<FirstRunWizardDraft>) => setDraft((current) => ({ ...current, ...patch }));

  const handleCreateProject = async (transferRepository = false) => {
    setIsCreating(true);
    setCreationError(undefined);
    setRepositoryTransferMessage(undefined);
    try {
      let persistedProjectId = createdProjectId;
      if (!persistedProjectId) {
        const project = createProjectFromFirstRunDraft(draft, projects.map((item) => item.id));
        const persistedProject = await createProject(project);
        persistedProjectId = persistedProject.id;
        setCreatedProjectId(persistedProject.id);
      }

      if (selectedRepository) {
        await giteaApi.linkProject(persistedProjectId, selectedRepository, repositoryAccessMode, {
          role: "primary",
          isPrimary: true,
          transfer: transferRepository,
        });
        await realClient.projects.syncGitSources(persistedProjectId).catch(() => undefined);
      }

      navigate(`/projects/${persistedProjectId}/overview?firstRun=complete`);
    } catch (error) {
      if (error instanceof ApiError && error.code === "GITEA_REPOSITORY_ALREADY_LINKED") {
        setRepositoryTransferMessage(error.message);
        setCreationError("Het project is opgeslagen, maar de gekozen code is nog aan een ander ProjectBrain-project gekoppeld.");
      } else {
        setCreationError(error instanceof Error ? error.message : "Het project kon niet worden aangemaakt.");
      }
    } finally { setIsCreating(false); }
  };

  const continueWithoutRepository = () => {
    if (createdProjectId) navigate(`/projects/${createdProjectId}/overview?firstRun=complete&repository=skipped`);
  };

  const nextStep = () => setStepIndex((index) => Math.min(steps.length - 1, index + 1));
  const previousStep = () => setStepIndex((index) => Math.max(0, index - 1));
  const activeValid = activeStep.id === "core" ? canContinueCore : activeStep.id === "outcome" ? canContinueOutcome : canCreate;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <section className="rounded-2xl border bg-background p-5 shadow-sm sm:p-7">
        <Button variant="ghost" size="sm" className="gap-2 px-0" onClick={() => navigate("/start")}><ArrowLeft size={14} />Terug</Button>
        <Badge className="mt-3 gap-2" variant="secondary"><Sparkles size={14} />Project voorbereiden</Badge>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Vertel ProjectBrain alleen wat echt nodig is</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">Doel, doelgroep en eerste gewenste resultaat vormen de basis. Repositorystructuur, documentatieprofiel en uitvoeringsprofielen worden daarna automatisch afgeleid en blijven aanpasbaar onder technische details.</p>
        {selectedRepository ? <div className="mt-5 flex items-start gap-3 rounded-xl border border-primary/25 bg-primary/5 p-4"><FolderGit2 size={18} className="mt-0.5 text-primary" /><div><p className="font-semibold">Bestaande code gekoppeld aan de start</p><p className="mt-1 text-sm text-muted-foreground">{selectedRepository} wordt na aanmaken automatisch als primaire projectbron gesynchroniseerd.</p></div></div> : <div className="mt-5 flex items-start gap-3 rounded-xl border border-primary/25 bg-primary/5 p-4"><FolderGit2 size={18} className="mt-0.5 text-primary" /><div><p className="font-semibold">Nieuwe Gitea-repository inbegrepen</p><p className="mt-1 text-sm text-muted-foreground">ProjectBrain maakt automatisch een private, geïnitialiseerde repository met een main-branch en koppelt die als primaire projectbron.</p></div></div>}
      </section>

      <section className="grid gap-5 lg:grid-cols-[220px_minmax(0,1fr)]">
        <Card className="h-fit">
          <CardHeader><CardTitle className="text-base">Voortgang</CardTitle><CardDescription>Stap {stepIndex + 1} van {steps.length}</CardDescription></CardHeader>
          <CardContent className="space-y-3">
            <Progress value={Math.round(((stepIndex + (activeValid ? 1 : 0)) / steps.length) * 100)} />
            <div className="space-y-2">{steps.map((step, index) => { const Icon = step.icon; const active = index === stepIndex; const done = index < stepIndex; return <button key={step.id} type="button" onClick={() => setStepIndex(index)} className={`w-full rounded-lg border p-3 text-left ${active ? "border-primary bg-primary/5" : "bg-background"}`}><div className="flex gap-3"><span className={`rounded-full p-1.5 ${done ? "bg-emerald-100 text-emerald-800" : active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{done ? <CheckCircle2 size={14} /> : <Icon size={14} />}</span><span><span className="block text-sm font-semibold">{step.label}</span><span className="mt-0.5 block text-xs text-muted-foreground">{step.description}</span></span></div></button>; })}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>{activeStep.label}</CardTitle><CardDescription>{activeStep.description}</CardDescription></CardHeader>
          <CardContent className="space-y-5">
            {activeStep.id === "core" ? <>
              <div className="grid gap-2"><Label htmlFor="project-name">Projectnaam</Label><Input id="project-name" value={draft.name} onChange={(event) => patchDraft({ name: event.target.value })} placeholder="Bijvoorbeeld ProjectBrain" /></div>
              <div className="grid gap-2"><Label htmlFor="project-description">Wat is dit project?</Label><Textarea id="project-description" value={draft.description} onChange={(event) => patchDraft({ description: event.target.value })} className="min-h-36" placeholder="Beschrijf het alsof je het aan iemand toont die het project nog niet kent." /></div>
              <div className="grid gap-2"><Label htmlFor="target-audience">Voor wie is het bedoeld? <span className="font-normal text-muted-foreground">Optioneel</span></Label><Input id="target-audience" value={draft.targetAudience} onChange={(event) => patchDraft({ targetAudience: event.target.value })} placeholder="Bijvoorbeeld studenten, beheerders, klanten…" /></div>
            </> : null}

            {activeStep.id === "outcome" ? <>
              <div className="grid gap-2"><Label htmlFor="primary-goal">Wat moet het project bereiken?</Label><Textarea id="primary-goal" value={draft.primaryGoal} onChange={(event) => patchDraft({ primaryGoal: event.target.value })} className="min-h-28" placeholder="Beschrijf de belangrijkste gewenste uitkomst." /></div>
              <div className="grid gap-2"><Label htmlFor="first-slice">Wat zou als eerste nuttig moeten werken? <span className="font-normal text-muted-foreground">Optioneel</span></Label><Textarea id="first-slice" value={draft.firstSlice} onChange={(event) => patchDraft({ firstSlice: event.target.value })} className="min-h-24" placeholder="Een kleine eerste oplevering is genoeg; ProjectBrain kan dit later verder opsplitsen." /></div>
              <div className="rounded-xl border bg-muted/20 p-4"><p className="font-semibold">Daarna neemt ProjectBrain het over</p><p className="mt-1 text-sm leading-6 text-muted-foreground">Bij bestaande code worden repository, stack, tests en documentatie automatisch gesynchroniseerd. Zonder bestaande code maakt ProjectBrain eerst een veilige Gitea-repository en bouwt het daarop verder.</p></div>
            </> : null}

            {activeStep.id === "review" ? <>
              {creationError ? <Card className="border-destructive/40 bg-destructive/5"><CardContent className="p-4 text-sm"><p className="font-semibold text-destructive">Aanmaken nog niet volledig afgerond</p><p className="mt-1 text-muted-foreground">{creationError}</p></CardContent></Card> : null}
              {repositoryTransferMessage && createdProjectId ? <Card className="border-amber-300 bg-amber-50/50"><CardHeader><CardTitle className="text-base">De repository is al gekoppeld</CardTitle><CardDescription>{repositoryTransferMessage}</CardDescription></CardHeader><CardContent className="space-y-3"><p className="text-sm text-muted-foreground">Verplaatsen verbreekt de koppeling bij het andere ProjectBrain-project. Dit is een echte projectbeslissing en wordt daarom niet automatisch uitgevoerd.</p><div className="flex flex-wrap gap-2"><Button onClick={() => void handleCreateProject(true)} disabled={isCreating}>{isCreating ? <Loader2 size={14} className="animate-spin" /> : null}Repository naar dit project verplaatsen</Button><Button variant="outline" onClick={continueWithoutRepository}>Doorgaan zonder repository</Button></div></CardContent></Card> : null}

              <div className="grid gap-3 sm:grid-cols-2"><div className="rounded-xl border p-4"><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Project</p><p className="mt-2 font-semibold">{draft.name || "Naam ontbreekt"}</p><p className="mt-1 text-sm text-muted-foreground">{draft.description || "Beschrijving ontbreekt"}</p></div><div className="rounded-xl border p-4"><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Eerste doel</p><p className="mt-2 text-sm">{draft.primaryGoal || "Doel ontbreekt"}</p><p className="mt-2 text-xs text-muted-foreground">{draft.firstSlice || "ProjectBrain bepaalt de eerste kleine oplevering op basis van het doel."}</p></div></div>
              <div className="rounded-xl border p-4"><p className="flex items-center gap-2 font-semibold"><FolderGit2 size={16} />Projectcode</p><p className="mt-1 text-sm text-muted-foreground">{selectedRepository ?? "Nieuwe private Gitea-repository"}</p><p className="mt-2 text-xs text-muted-foreground">{selectedRepository ? "Na het koppelen synchroniseert ProjectBrain repositorybronnen automatisch. Je hoeft geen apart bronmateriaal toe te voegen om verder te kunnen." : "De repository wordt geïnitialiseerd op main, direct als primaire bron gekoppeld en daarna automatisch in de portfolio-opvolging opgenomen."}</p></div>

              <details className="rounded-xl border bg-muted/10">
                <summary className="flex cursor-pointer list-none items-center gap-2 p-4 text-sm font-medium"><Settings2 size={16} />Technische details</summary>
                <div className="grid gap-4 border-t p-4 sm:grid-cols-2">
                  <div className="grid gap-2"><Label htmlFor="preferred-stack">Voorkeurstechnologie</Label><Input id="preferred-stack" value={draft.preferredStack} onChange={(event) => patchDraft({ preferredStack: event.target.value })} placeholder="ProjectBrain kan dit ook uit de repository afleiden." /></div>
                  <div className="grid gap-2"><Label htmlFor="project-type">Projectprofiel</Label><select id="project-type" value={draft.projectType} onChange={(event) => patchDraft({ projectType: event.target.value as FirstRunWizardDraft["projectType"] })} className="h-10 rounded-md border bg-background px-3 text-sm">{projectTypeOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></div>
                  <div className="grid gap-2"><Label htmlFor="doc-depth">Documentatiediepte</Label><select id="doc-depth" value={draft.documentationDepth} onChange={(event) => patchDraft({ documentationDepth: event.target.value as FirstRunWizardDraft["documentationDepth"] })} className="h-10 rounded-md border bg-background px-3 text-sm">{documentationDepthOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></div>
                  <div className="rounded-lg border bg-background p-3"><p className="flex items-center gap-2 text-sm font-semibold"><FileCode2 size={15} />Automatisch profiel</p><p className="mt-1 text-xs text-muted-foreground">{recommendation.initialDocs.length} documenttypes · {recommendation.recommendedSkills.length} interne uitvoeringsprofielen. Deze worden niet als verplichte gebruikersstappen aangeboden.</p></div>
                </div>
              </details>
            </> : null}

            <div className="flex flex-col gap-2 border-t pt-5 sm:flex-row sm:items-center sm:justify-between">
              <Button variant="outline" disabled={stepIndex === 0} onClick={previousStep}><ArrowLeft size={14} />Vorige</Button>
              {stepIndex < steps.length - 1 ? <Button disabled={!activeValid} onClick={nextStep}>Verder <ArrowRight size={14} /></Button> : <Button disabled={!canCreate || isCreating || Boolean(repositoryTransferMessage)} onClick={() => void handleCreateProject()}>{isCreating ? <Loader2 size={14} className="animate-spin" /> : <Rocket size={14} />}{createdProjectId ? "Repository opnieuw koppelen" : "Project maken"}</Button>}
            </div>
          </CardContent>
        </Card>
      </section>
    </div>
  );
};

export default FirstRunProjectWizard;
