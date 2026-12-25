"use client";

import { PageHeader } from "@/components/ui/PageHeader";
import { valueLabel } from "@/shared/lib/valueLabels";
import { getUserFacingError } from "@/shared/lib/userFacingError";
import React from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Brain, Copy, Database, FileInput, PackageCheck, RotateCw, Server, ShieldCheck, Sparkles, Terminal, TerminalSquare } from "lucide-react";
import { useProject } from "@/shared/contexts/ProjectContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, Badge, Textarea } from "@/components/ui";
import { BuildLoopActionRail } from "@/shared/components/BuildLoopActionRail";
import { ProjectRouteFallback } from "@/shared/components/ProjectRouteFallback";
import { generatePromptFromContextPackMock } from "@/shared/lib/projectbrainActions";
import { showError, showSuccess } from "@/utils/toast";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { realClient } from "@/shared/api/realClient";
import { useProjectContextPackSelectionData, useProjectContextPacksData } from "@/shared/hooks/useProjectData";
import { formatSkillsForCodexHandoff, getActiveProjectSkills, getSkillCoverageSummary } from "@/shared/lib/codexSkills";
import { formatCodexSessionPackMarkdown } from "@/shared/lib/codexSessionPack";
import { formatImportableFeedbackTemplate } from "@/shared/lib/codexSessionPackExport";
import type { ContextPack } from "@/shared/lib/model";
import { getPendingProjectReviewCount } from "@/shared/lib/buildLoopWalkthrough";

const asBullets = (items: string[] | undefined, fallback: string) =>
  items?.length ? items.map((item) => `- ${item}`).join("\n") : `- ${fallback}`;

type PromptOriginBoundary = {
  label: string;
  state: string;
  description: string;
  variant: "default" | "secondary" | "outline" | "destructive";
};

const createLocalPromptFromContextPack = ({
  contextPack,
  objective,
  persona,
  targetTool,
}: {
  contextPack: ContextPack;
  objective: string;
  persona: string;
  targetTool: string;
}) => [
  `# ${targetTool} prompt generated from context pack`,
  "",
  `This prompt was generated from ProjectBrain context pack "${contextPack.title}" (${contextPack.id}).`,
  "",
  `Persona: ${persona}`,
  `Objective: ${objective}`,
  "",
  "## Context summary",
  contextPack.summary,
  "",
  "## Required constraints",
  asBullets(contextPack.constraints, "Keep the work scoped to the selected objective and project DNA."),
  "",
  "## Risks to watch",
  asBullets(contextPack.risks, "Call out unknowns and do not treat assumptions as verified truth."),
  "",
  "## Architecture notes",
  asBullets(contextPack.architectureNotes, "Use the current project architecture and avoid unrelated rewrites."),
  "",
  "## Evidence and signals",
  asBullets(contextPack.signals, "Use only the selected context pack and clearly report gaps."),
  "",
  "## Expected output",
  "- Changed files summary",
  "- Validation commands and results",
  "- Risks, skipped scope, and follow-up work",
  "- Clear final report that can be pasted back into ProjectBrain Execution Feedback",
].join("\n");

const PromptGenerator = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { activeProjectId, projects, contextPacks } = useProject();
  const { projectId: routeProjectId } = useParams();
  const projectId = routeProjectId || activeProjectId;
  const contextPackId = searchParams.get("contextPackId");
  const featureId = searchParams.get("featureId");
  const focusAreaId = searchParams.get("focusAreaId");
  const targetTool = searchParams.get("targetTool") || "codex";
  const persona = searchParams.get("persona") || "developer";
  const objective = searchParams.get("objective") || "Execute context-first feature flow based on active context pack";
  const handoffId = searchParams.get("handoffId");
  const isRealMode = projectBrainClientMode === "real";

  const project = projects.find((item) => item.id === projectId);
  const realContextPacksState = useProjectContextPacksData(project?.id);
  const [promptText, setPromptText] = React.useState("");
  const [isGenerating, setIsGenerating] = React.useState(false);
  const [generationSource, setGenerationSource] = React.useState<"mock" | "real" | undefined>();
  const [generationError, setGenerationError] = React.useState<string | undefined>();
  const [promptObjective, setPromptObjective] = React.useState(objective);
  const activeSkills = project ? getActiveProjectSkills(project) : [];
  const skillCoverage = project ? getSkillCoverageSummary(project, activeSkills) : undefined;
  const skillBlock = formatSkillsForCodexHandoff(activeSkills);
  const activeHandoffs = (project?.codexHandoffs ?? []).filter((handoff) => !handoff.archived);
  const selectedHandoff = activeHandoffs.find((handoff) => handoff.id === handoffId) ?? activeHandoffs[0];
  const selectedHandoffReview = selectedHandoff ? (project?.handoffReviews ?? []).find((review) => review.handoffId === selectedHandoff.id && !review.archived) : undefined;
  const activeSessionPacks = (project?.codexSessionPacks ?? []).filter((pack) => !pack.archived);
  const selectedSessionPack = selectedHandoff
    ? activeSessionPacks.find((pack) => pack.linkedHandoffId === selectedHandoff.id) ?? activeSessionPacks[0]
    : activeSessionPacks[0];
  const handoffReviewBlock = selectedHandoffReview
    ? [
        "## Pre-execution impact review",
        `Decision: ${selectedHandoffReview.decision}`,
        `Recommended decision: ${selectedHandoffReview.recommendedReviewDecision}`,
        `Highest risk: ${selectedHandoffReview.riskSummary.highestRisk}`,
        `Validation coverage: ${selectedHandoffReview.validationCoverage.coverageScore}%`,
        "Expected file impacts:",
        ...selectedHandoffReview.simulatedFileImpacts.slice(0, 12).map((impact) => `- ${impact.riskLevel.toUpperCase()} ${impact.action.toUpperCase()} ${impact.path}: ${impact.expectedChangeSummary}`),
        "Ontbrekende waarborgen:",
        ...(selectedHandoffReview.missingSafeguards.length ? selectedHandoffReview.missingSafeguards.map((item) => `- ${item}`) : ["- none"]),
        "Rollback notes:",
        ...(selectedHandoffReview.rollbackCoverage.missingRollbackNotes.length ? selectedHandoffReview.rollbackCoverage.missingRollbackNotes.map((item) => `- ${item}`) : ["- rollback coverage looks adequate"]),
      ].join("\n")
    : "";
  const withSkillBlock = React.useCallback(
    (generatedText: string) => (skillBlock ? [generatedText, "", skillBlock].join("\n") : generatedText),
    [skillBlock],
  );

  const useSessionPackPrompt = React.useCallback(() => {
    if (!selectedSessionPack) return;
    setPromptText(formatCodexSessionPackMarkdown(selectedSessionPack));
    setGenerationSource("mock");
    showSuccess("Prompt van sessiepakket geladen");
  }, [selectedSessionPack]);

  const copySessionPackFeedbackTemplate = React.useCallback(async () => {
    if (!selectedSessionPack) return;
    await navigator.clipboard?.writeText(formatImportableFeedbackTemplate(selectedSessionPack));
    showSuccess("Feedbacksjabloon van het sessiepakket gekopieerd");
  }, [selectedSessionPack]);
  const selectionRequest = React.useMemo(
    () => ({
      mode: targetTool === "codex" ? "codex" as const : "ai" as const,
      intent: promptObjective,
      ...(featureId ? { targetType: "feature" as const, targetId: featureId } : { targetType: "project" as const }),
      maxPacks: 3,
    }),
    [featureId, promptObjective, targetTool],
  );
  const selectorState = useProjectContextPackSelectionData(
    project?.id,
    selectionRequest,
    project?.activeContextPackId,
  );
  const autoPrimaryContextPackId = selectorState.data?.primaryContextPackId;
  const availableContextPacks = isRealMode
    ? realContextPacksState.data ?? []
    : contextPacks.filter((pack) => pack.projectId === project?.id);
  const activePack = project
    ? availableContextPacks.find((pack) => pack.id === contextPackId) ??
      availableContextPacks.find((pack) => pack.id === autoPrimaryContextPackId) ??
      availableContextPacks.find((pack) => pack.id === project.activeContextPackId) ??
      availableContextPacks[0]
    : undefined;
  const originBoundaries: PromptOriginBoundary[] = [
    {
      label: "Lokaal gegenereerd",
      state: !isRealMode ? "available" : "standby",
      description: "Deterministische generatie in de browser op basis van de projecttoestand. Nuttig voor planning, niet als blijvende kennis uit de backend.",
      variant: !isRealMode ? "secondary" : "outline",
    },
    {
      label: "Gegenereerd door de backend",
      state: isRealMode ? "enabled" : "disabled",
      description: "Gebruikt het Fastify-promptendpoint alleen als VITE_PROJECTBRAIN_CLIENT_MODE=real.",
      variant: isRealMode ? "default" : "outline",
    },
    {
      label: "Geïmporteerd overdrachtsbewijs",
      state: selectedHandoff || selectedSessionPack ? "linked" : "niet gekoppeld",
      description: "Overdrachts- en sessiepakketmateriaal kan worden ingevoegd, maar blijft invoer die je zelf moet nakijken.",
      variant: selectedHandoff || selectedSessionPack ? "secondary" : "outline",
    },
    {
      label: "Vastgestelde projectkennis",
      state: activePack?.trust.approvalState ?? "geen contextpakket",
      description: "Alleen goedgekeurde context en goedgekeurde beoordelingsbeslissingen gelden als vastgestelde projectkennis.",
      variant: activePack?.trust.approvalState === "approved" ? "default" : "destructive",
    },
  ];

  const generatePrompt = async () => {
    if (!project || !activePack) return;
    setIsGenerating(true);
    setGenerationError(undefined);

    try {
      if (isRealMode) {
        const response = await realClient.prompts.generatePromptFromContextPack({
          projectId: project.id,
          contextPackId: activePack.id,
          targetTool,
          persona,
          objective: promptObjective,
        });
        setPromptText(withSkillBlock(response.data.generatedText ?? ""));
        setGenerationSource("real");
        showSuccess("Prompt gegenereerd uit een contextpakket van de echte backend.");
        return;
      }

      const result = generatePromptFromContextPackMock({
        projectId: project.id,
        contextPackId: activePack.id,
        targetTool,
        persona,
        objective: promptObjective,
        focusAreaId: focusAreaId ?? undefined,
        featureId: featureId ?? undefined,
      });

      if (result.success) {
        setPromptText(withSkillBlock(result.data?.generatedText ?? ""));
        setGenerationSource("mock");
        showSuccess(result.message || "Prompt gegenereerd uit contextpakket.");
      } else {
        setPromptText(withSkillBlock(createLocalPromptFromContextPack({
          contextPack: activePack,
          objective: promptObjective,
          persona,
          targetTool,
        })));
        setGenerationSource("mock");
        showSuccess("Prompt gegenereerd uit lokaal contextpakket.");
      }
    } catch (error) {
      const message = getUserFacingError(error, "Prompt genereren is mislukt.");
      setGenerationError(message);
      showError(message);
    } finally {
      setIsGenerating(false);
    }
  };

  React.useEffect(() => {
    setPromptText("");
    setGenerationSource(undefined);
    setGenerationError(undefined);
  }, [activePack?.id, focusAreaId, featureId, targetTool, persona, promptObjective, isRealMode]);

  if (!project) return <ProjectRouteFallback projectId={projectId} />;

  return (
    <div className="space-y-6">
      <PageHeader title="Promptbouwer" subtitle="Elke prompt komt uit het actieve contextpakket." />

      <BuildLoopActionRail
        projectId={project.id}
        activeStep="prompt-builder"
        promptCount={promptText ? 1 : 0}
        handoffCount={activeHandoffs.length}
        sessionPackCount={activeSessionPacks.length}
        feedbackCount={(project.codexExecutionFeedback ?? []).filter((feedback) => !feedback.archived).length}
        reviewCount={getPendingProjectReviewCount(project) + (project.handoffReviews ?? []).filter((review) => !review.archived && review.decision === "pending").length}
        truthCount={(project.codexExecutionFeedback ?? []).filter((feedback) => !feedback.archived && feedback.evidenceStatus === "accepted").length}
        currentStateCount={(project.codexExecutionFeedback ?? []).some((feedback) => !feedback.archived && feedback.evidenceStatus === "accepted") ? 1 : 0}
        title="De Promptbouwer is de eerste leveringsstap"
        description="Kies context, genereer een prompt die veilig te beoordelen is en breng die daarna naar Overdrachten, sessiepakketten, uitvoeringsresultaat en beoordeelde vastgestelde projectkennis."
      />

      <Card className="">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Sparkles size={18} /> Wat moet AI/Codex doen?</CardTitle>
          <CardDescription>Schrijf eerst de taak. ProjectBrain kiest het beste contextpakket en genereert daarna de implementatieprompt.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Textarea
            value={promptObjective}
            onChange={(event) => setPromptObjective(event.target.value)}
            className="min-h-28"
            placeholder="Beschrijf de implementatie-, beoordelings-, documentatie- of architectuurtaak die AI/Codex moet uitvoeren..."
          />
          <div className="flex flex-wrap gap-2">
            <Button onClick={generatePrompt} disabled={isGenerating || !activePack}>
              {isGenerating ? "Bezig met genereren…" : "Prompt genereren"}
            </Button>
            <Button variant="outline" onClick={() => navigate(`/projects/${project.id}/context-packs`)}>Contextpakketten openen</Button>
          </div>
        </CardContent>
      </Card>

      <Card className="border-dashed bg-transparent shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            {isRealMode ? <Server size={14} /> : <Database size={14} />}
            Bron van de prompt
          </CardTitle>
          <CardDescription>
            {isRealMode
              ? "Echte backendmodus is ingeschakeld. Promptgeneratie gebruikt het Fastify R4-endpoint en de selector-API."
              : "Lokale modus is ingeschakeld. Promptgeneratie blijft lokaal en gebruikt dezelfde deterministische selectielogica."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <Badge variant={isRealMode ? "default" : "secondary"}>{isRealMode ? "Live" : "Local"}</Badge>
          {isRealMode && realContextPacksState.isLoading ? <Badge variant="outline">Contextpakketten laden</Badge> : null}
          {isRealMode && realContextPacksState.error ? (
            <Badge variant="destructive">{realContextPacksState.error.message}</Badge>
          ) : null}
          {isRealMode ? (
            <Button size="sm" variant="outline" onClick={realContextPacksState.reload}>
              <RotateCw size={14} className="mr-1" /> Pakketten herladen
            </Button>
          ) : null}
        </CardContent>
      </Card>

      <Card className="bg-warning/10">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <ShieldCheck size={14} /> Herkomst en grens van vastgestelde kennis
          </CardTitle>
          <CardDescription>
            De Promptbouwer maakt onderscheid tussen lokaal gegenereerd, gegenereerd door de backend, geïmporteerd overdrachtsmateriaal en vastgestelde projectkennis voordat een prompt naar Codex wordt gekopieerd.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {originBoundaries.map((boundary) => (
            <div key={boundary.label} className="pb-tile p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">{boundary.label}</p>
                <Badge variant={boundary.variant}>{boundary.state}</Badge>
              </div>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">{boundary.description}</p>
            </div>
          ))}
          <div className="pb-tile p-3 text-sm md:col-span-2 xl:col-span-4">
            <div className="flex items-start gap-2">
              <FileInput size={15} className="mt-0.5 text-warning" />
              <p className="text-xs leading-5 text-muted-foreground">
                Een gegenereerde prompt kopiëren wijzigt de vastgestelde projectkennis niet. Plak het uiteindelijke Codex-resultaat terug in Uitvoeringsresultaat en beoordeel het bewijs voordat het projectgeheugen wordt.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="border-info/30 bg-info/10 ">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <Terminal size={14} /> Actieve uitvoeringsprofielen
          </CardTitle>
          <CardDescription>
            De Promptbouwer voegt instructies van de gekozen profielen, controlecommando's en kwaliteitscontroles toe aan de gegenereerde overdracht.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-xs text-muted-foreground">
          <div className="flex flex-wrap gap-2">
            <Badge variant={activeSkills.length ? "default" : "destructive"}>{activeSkills.length} actief</Badge>
            <Badge variant="outline">{skillCoverage?.requiredContextCount ?? 0} contextvereisten</Badge>
            <Badge variant="outline">{skillCoverage?.validationCommandCount ?? 0} controlecommando's</Badge>
            <Badge variant="outline">{skillCoverage?.outputArtifactCount ?? 0} uitvoerresultaten</Badge>
          </div>
          <div className="flex flex-wrap gap-2">
            {activeSkills.slice(0, 6).map((skill) => (
              <Badge key={skill.id} variant="secondary">{skill.name}</Badge>
            ))}
            {activeSkills.length > 6 ? <Badge variant="outline">+{activeSkills.length - 6} meer</Badge> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/skills`)}>
              Profielen instellen
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                await navigator.clipboard?.writeText(skillBlock);
                showSuccess("Actief profielblok gekopieerd");
              }}
              disabled={!skillBlock}
            >
              Profielblok kopiëren
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <TerminalSquare size={14} /> Bron: Codex-overdracht
          </CardTitle>
          <CardDescription>
            Overdrachtsprompts bevatten toegestane bestanden, verboden wijzigingen, profielinstructies, controlematrix, rollback en het vereiste rapportformaat.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-xs text-muted-foreground">
          {selectedHandoff ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Badge>{selectedHandoff.qualityScore.score}% kwaliteit</Badge>
                <Badge variant="outline">{selectedHandoff.sourceType}</Badge>
                <Badge variant={selectedHandoff.warnings.length ? "destructive" : "secondary"}>{selectedHandoff.warnings.length} {selectedHandoff.warnings.length === 1 ? "waarschuwing" : "waarschuwingen"}</Badge>
                <Badge variant={selectedHandoffReview?.decision === "approved" ? "secondary" : "outline"}>{selectedHandoffReview ? `review ${selectedHandoffReview.decision}` : "geen beoordeling"}</Badge>
              </div>
              <p className="font-medium text-foreground">{selectedHandoff.title}</p>
              <p>{selectedHandoff.objective}</p>
              {selectedHandoffReview ? (
                <div className="pb-tile p-2">
                  <p className="font-medium text-foreground">Impactbeoordeling vóór uitvoering</p>
                  <p>Risico {selectedHandoffReview.riskSummary.highestRisk} - controle {selectedHandoffReview.validationCoverage.coverageScore}% - rollback {selectedHandoffReview.rollbackCoverage.coverageScore}%.</p>
                  {selectedHandoffReview.missingSafeguards[0] ? <p className="text-warning">{selectedHandoffReview.missingSafeguards[0]}</p> : null}
                </div>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => {
                  setPromptText(handoffReviewBlock ? [selectedHandoff.promptText, "", handoffReviewBlock].join("\n") : selectedHandoff.promptText);
                  setGenerationSource("mock");
                  showSuccess("Codex-overdrachtsprompt geladen");
                }}>
                  promptText van overdracht gebruiken
                </Button>
                <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/handoffs`)}>
                  Codex-overdrachten openen
                </Button>
              </div>
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <p>Er bestaat nog geen Codex-overdracht.</p>
              <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/handoffs`)}>
                Overdracht maken
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <PackageCheck size={14} /> Bron: Codex-sessiepakket
          </CardTitle>
          <CardDescription>
            Kies een sessiepakket als de gegenereerde prompt de goedgekeurde overdrachtsscope, het beoordelingsbewijs, het controleplan en het feedbacksjabloon moet meenemen.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-xs text-muted-foreground">
          {selectedSessionPack ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Badge>{selectedSessionPack.qualityScore.score}% pakket</Badge>
                <Badge variant="outline">{selectedSessionPack.sections.length} secties</Badge>
                <Badge variant="outline">{selectedSessionPack.validationPlan.requiredCommands.length} controles</Badge>
                <Badge variant={selectedSessionPack.warnings.length ? "destructive" : "secondary"}>{selectedSessionPack.warnings.length} {selectedSessionPack.warnings.length === 1 ? "waarschuwing" : "waarschuwingen"}</Badge>
              </div>
              <p className="font-medium text-foreground">{selectedSessionPack.title}</p>
              <p>{selectedSessionPack.objective}</p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={useSessionPackPrompt}>
                  Prompt van sessiepakket gebruiken
                </Button>
                <Button size="sm" variant="outline" onClick={copySessionPackFeedbackTemplate}>
                  Feedbacksjabloon kopiëren
                </Button>
                <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/session-packs`)}>
                  Sessiepakketten openen
                </Button>
              </div>
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <p>Er bestaat nog geen sessiepakket.</p>
              <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/session-packs`)}>
                Sessiepakket maken
              </Button>
            </div>
          )}
        </CardContent>
      </Card>


      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <Sparkles size={14} /> Automatische pakketkeuze voor deze prompt
          </CardTitle>
          <CardDescription>
            De Promptbouwer geeft nu voorrang aan een expliciete contextPackId in de URL, daarna aan de automatische selector en daarna aan het actieve pakket van de werkruimte.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-xs text-muted-foreground">
          {selectorState.error ? <p className="text-destructive">Selector mislukt: {selectorState.error.message}</p> : null}
          {selectorState.data ? (
            <>
              <p className="text-foreground font-medium">{selectorState.data.decisionSummary}</p>
              <p>Modus: {selectorState.data.mode} · Primair: {selectorState.data.primaryContextPackId ?? "none"}</p>
              <div className="grid gap-2 md:grid-cols-3">
                {selectorState.data.candidates.slice(0, 3).map((candidate) => (
                  <div key={candidate.contextPackId} className="pb-tile p-2">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-medium text-foreground">{candidate.title}</span>
                      <Badge variant={candidate.contextPackId === selectorState.data?.primaryContextPackId ? "default" : "secondary"}>{candidate.score}</Badge>
                    </div>
                    <p className="mt-1">{candidate.reasons[0]}</p>
                    {candidate.warnings[0] ? <p className="mt-1 text-warning">{candidate.warnings[0]}</p> : null}
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p>Nog geen resultaat van de selector.</p>
          )}
        </CardContent>
      </Card>

      {!activePack ? (
        <p className="text-sm text-muted-foreground">
          Geen actief contextpakket beschikbaar. Ga eerst naar <Link
            to={`/projects/${project.id}/context-packs`}
            className="underline text-primary"
          >
            Contextpakketten
          </Link>{" "}
          .
        </p>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="text-sm flex items-center gap-2">
                <Brain size={14} /> Actief contextpakket
              </CardTitle>
              <CardDescription>{activePack.title}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <p>Contextpakket-ID: {activePack.id}</p>
              <p>Bron: {activePack.trust.source}</p>
              <p>Gekozen door automatische stroom: {autoPrimaryContextPackId === activePack.id ? "Yes" : "No"}</p>
              <p>Actief in werkruimte: {project.activeContextPackId === activePack.id ? "Yes" : "No"}</p>
              <div className="flex flex-wrap gap-2">
                <Badge variant="secondary">zekerheid {activePack.trust.confidence}%</Badge>
                <Badge variant="outline">goedkeuring {valueLabel(activePack.trust.approvalState)}</Badge>
                <Badge variant="outline">laatst gecontroleerd {new Date(activePack.trust.lastChecked).toLocaleString()}</Badge>
                {generationSource ? <Badge variant="outline">gegenereerd via {generationSource === "real" ? "backend" : "local"}</Badge> : null}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Metadata van gegenereerde prompt</CardTitle>
              <CardDescription>Primair pad: actief contextpakket → Promptbouwer → vervolguitvoering.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <p>Doeltool: {targetTool}</p>
              <p>Persona: {persona}</p>
              <p>Doel: {promptObjective}</p>
            </CardContent>
          </Card>

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={generatePrompt} disabled={isGenerating}>
              {isGenerating ? "Bezig met genereren…" : "Prompt genereren"}
            </Button>
            <Button
              variant="outline"
              aria-label="Genereren en prompt kopiëren"
              onClick={() => {
                if (promptText) {
                  navigator.clipboard.writeText(promptText);
                  showSuccess("Prompt naar klembord gekopieerd");
                }
              }}
              disabled={!promptText}
            >
              <Copy size={16} className="mr-2" />
              Prompt kopiëren
            </Button>
          </div>

          {generationError ? <p className="text-sm text-destructive">{generationError}</p> : null}
          <Textarea value={promptText} readOnly className="min-h-40 font-mono text-xs" />
          <div className="pb-tile p-4 whitespace-pre-wrap text-sm">
            {promptText || "Klik op Prompt genereren om een prompt te maken uit het gekozen contextpakket."}
          </div>
        </>
      )}
    </div>
  );
};

export default PromptGenerator;
