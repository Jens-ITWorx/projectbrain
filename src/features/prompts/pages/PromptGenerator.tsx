"use client";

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
        "Missing safeguards:",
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
    showSuccess("Session pack prompt loaded");
  }, [selectedSessionPack]);

  const copySessionPackFeedbackTemplate = React.useCallback(async () => {
    if (!selectedSessionPack) return;
    await navigator.clipboard?.writeText(formatImportableFeedbackTemplate(selectedSessionPack));
    showSuccess("Session pack feedback template copied");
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
      label: "Generated locally",
      state: !isRealMode ? "available" : "standby",
      description: "Deterministic browser/project-state generation. Useful for planning, not durable backend truth.",
      variant: !isRealMode ? "secondary" : "outline",
    },
    {
      label: "Generated from backend",
      state: isRealMode ? "enabled" : "disabled",
      description: "Uses the Fastify prompt endpoint only when VITE_PROJECTBRAIN_CLIENT_MODE=real.",
      variant: isRealMode ? "default" : "outline",
    },
    {
      label: "Imported handoff evidence",
      state: selectedHandoff || selectedSessionPack ? "linked" : "not linked",
      description: "Handoff and Session Pack material can be inserted, but remains operator-reviewed input.",
      variant: selectedHandoff || selectedSessionPack ? "secondary" : "outline",
    },
    {
      label: "Accepted truth",
      state: activePack?.trust.approvalState ?? "no context pack",
      description: "Only approved context and accepted review decisions should be treated as project truth.",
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
        showSuccess("Prompt generated from real backend context pack.");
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
        showSuccess(result.message || "Prompt generated from context pack.");
      } else {
        setPromptText(withSkillBlock(createLocalPromptFromContextPack({
          contextPack: activePack,
          objective: promptObjective,
          persona,
          targetTool,
        })));
        setGenerationSource("mock");
        showSuccess("Prompt generated from local context pack.");
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Prompt generation failed.";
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
      <div className="space-y-2">
        <h3 className="text-xl font-medium">Prompt Builder</h3>
        <p className="text-sm text-muted-foreground">
          Active Context Pack flow: prompts are always generated from an active context pack.
        </p>
      </div>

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
        title="Prompt Builder is the first delivery step"
        description="Choose context, generate a review-safe prompt, then move it into Handoffs, Session Packs, execution feedback and reviewed project truth."
      />

      <Card className="border-l-4 border-l-primary">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Sparkles size={18} /> What should AI/Codex do?</CardTitle>
          <CardDescription>Write the task first. ProjectBrain will choose the best context pack, then generate the implementation prompt.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Textarea
            value={promptObjective}
            onChange={(event) => setPromptObjective(event.target.value)}
            className="min-h-28"
            placeholder="Describe the implementation, review, documentation or architecture task you want AI/Codex to perform..."
          />
          <div className="flex flex-wrap gap-2">
            <Button onClick={generatePrompt} disabled={isGenerating || !activePack}>
              {isGenerating ? "Generating..." : "Generate prompt"}
            </Button>
            <Button variant="outline" onClick={() => navigate(`/projects/${project.id}/context-packs`)}>Open context packs</Button>
          </div>
        </CardContent>
      </Card>

      <Card className="border-dashed bg-muted/20">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            {isRealMode ? <Server size={14} /> : <Database size={14} />}
            Prompt data source
          </CardTitle>
          <CardDescription>
            {isRealMode
              ? "Real backend mode is enabled. Prompt generation uses the Fastify R4 endpoint and the selector API."
              : "Local mode is enabled. Prompt generation stays local and uses the same deterministic selector logic."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <Badge variant={isRealMode ? "default" : "secondary"}>{isRealMode ? "Live" : "Local"}</Badge>
          {isRealMode && realContextPacksState.isLoading ? <Badge variant="outline">Loading context packs</Badge> : null}
          {isRealMode && realContextPacksState.error ? (
            <Badge variant="destructive">{realContextPacksState.error.message}</Badge>
          ) : null}
          {isRealMode ? (
            <Button size="sm" variant="outline" onClick={realContextPacksState.reload}>
              <RotateCw size={14} className="mr-1" /> Reload packs
            </Button>
          ) : null}
        </CardContent>
      </Card>

      <Card className="border-l-4 border-l-amber-500">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <ShieldCheck size={14} /> Origin and truth boundary
          </CardTitle>
          <CardDescription>
            Prompt Builder separates generated locally, generated from backend, imported handoff material and accepted truth before a prompt is copied into Codex.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {originBoundaries.map((boundary) => (
            <div key={boundary.label} className="rounded-lg border bg-background p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">{boundary.label}</p>
                <Badge variant={boundary.variant}>{boundary.state}</Badge>
              </div>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">{boundary.description}</p>
            </div>
          ))}
          <div className="rounded-lg border bg-background p-3 text-sm md:col-span-2 xl:col-span-4">
            <div className="flex items-start gap-2">
              <FileInput size={15} className="mt-0.5 text-amber-600" />
              <p className="text-xs leading-5 text-muted-foreground">
                Copying a generated prompt does not update project truth. Paste the final Codex result back into Execution Feedback, then review the evidence before it becomes accepted project memory.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="border-cyan-200 bg-cyan-50/40 dark:border-cyan-900 dark:bg-cyan-950/20">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <Terminal size={14} /> Active Codex Skills
          </CardTitle>
          <CardDescription>
            Prompt Builder appends selected skill instructions, validation commands and quality checks to the generated handoff.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-xs text-muted-foreground">
          <div className="flex flex-wrap gap-2">
            <Badge variant={activeSkills.length ? "default" : "destructive"}>{activeSkills.length} active</Badge>
            <Badge variant="outline">{skillCoverage?.requiredContextCount ?? 0} context requirements</Badge>
            <Badge variant="outline">{skillCoverage?.validationCommandCount ?? 0} validation commands</Badge>
            <Badge variant="outline">{skillCoverage?.outputArtifactCount ?? 0} output artifacts</Badge>
          </div>
          <div className="flex flex-wrap gap-2">
            {activeSkills.slice(0, 6).map((skill) => (
              <Badge key={skill.id} variant="secondary">{skill.name}</Badge>
            ))}
            {activeSkills.length > 6 ? <Badge variant="outline">+{activeSkills.length - 6} more</Badge> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/skills`)}>
              Configure skills
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                await navigator.clipboard?.writeText(skillBlock);
                showSuccess("Active skill block copied");
              }}
              disabled={!skillBlock}
            >
              Copy skill block
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="border-l-4 border-l-cyan-500">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <TerminalSquare size={14} /> Codex Handoff source
          </CardTitle>
          <CardDescription>
            Handoff prompts include allowed files, forbidden changes, skill instructions, validation matrix, rollback and required report format.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-xs text-muted-foreground">
          {selectedHandoff ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Badge>{selectedHandoff.qualityScore.score}% quality</Badge>
                <Badge variant="outline">{selectedHandoff.sourceType}</Badge>
                <Badge variant={selectedHandoff.warnings.length ? "destructive" : "secondary"}>{selectedHandoff.warnings.length} warnings</Badge>
                <Badge variant={selectedHandoffReview?.decision === "approved" ? "secondary" : "outline"}>{selectedHandoffReview ? `review ${selectedHandoffReview.decision}` : "no review"}</Badge>
              </div>
              <p className="font-medium text-foreground">{selectedHandoff.title}</p>
              <p>{selectedHandoff.objective}</p>
              {selectedHandoffReview ? (
                <div className="rounded-md border bg-background p-2">
                  <p className="font-medium text-foreground">Pre-execution impact review</p>
                  <p>Risk {selectedHandoffReview.riskSummary.highestRisk} - validation {selectedHandoffReview.validationCoverage.coverageScore}% - rollback {selectedHandoffReview.rollbackCoverage.coverageScore}%.</p>
                  {selectedHandoffReview.missingSafeguards[0] ? <p className="text-amber-700">{selectedHandoffReview.missingSafeguards[0]}</p> : null}
                </div>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => {
                  setPromptText(handoffReviewBlock ? [selectedHandoff.promptText, "", handoffReviewBlock].join("\n") : selectedHandoff.promptText);
                  setGenerationSource("mock");
                  showSuccess("Codex handoff prompt loaded");
                }}>
                  Use handoff promptText
                </Button>
                <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/handoffs`)}>
                  Open Codex Handoffs
                </Button>
              </div>
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <p>No Codex handoff exists yet.</p>
              <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/handoffs`)}>
                Create handoff
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="border-l-4 border-l-emerald-500 bg-emerald-50/40">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <PackageCheck size={14} /> Codex Session Pack source
          </CardTitle>
          <CardDescription>
            Prefer a session pack when you want the generated prompt to carry approved handoff scope, review evidence, validation plan and feedback template.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-xs text-muted-foreground">
          {selectedSessionPack ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Badge>{selectedSessionPack.qualityScore.score}% pack</Badge>
                <Badge variant="outline">{selectedSessionPack.sections.length} sections</Badge>
                <Badge variant="outline">{selectedSessionPack.validationPlan.requiredCommands.length} validations</Badge>
                <Badge variant={selectedSessionPack.warnings.length ? "destructive" : "secondary"}>{selectedSessionPack.warnings.length} warnings</Badge>
              </div>
              <p className="font-medium text-foreground">{selectedSessionPack.title}</p>
              <p>{selectedSessionPack.objective}</p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={useSessionPackPrompt}>
                  Use session pack prompt
                </Button>
                <Button size="sm" variant="outline" onClick={copySessionPackFeedbackTemplate}>
                  Copy feedback template
                </Button>
                <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/session-packs`)}>
                  Open Session Packs
                </Button>
              </div>
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <p>No session pack exists yet.</p>
              <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${project.id}/session-packs`)}>
                Create session pack
              </Button>
            </div>
          )}
        </CardContent>
      </Card>


      <Card className="border-primary/20 bg-primary/5">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <Sparkles size={14} /> Automatic pack choice for this prompt
          </CardTitle>
          <CardDescription>
            Prompt Builder now prefers an explicit URL contextPackId, then the automatic selector, then the workspace active pack.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-xs text-muted-foreground">
          {selectorState.error ? <p className="text-destructive">Selector failed: {selectorState.error.message}</p> : null}
          {selectorState.data ? (
            <>
              <p className="text-foreground font-medium">{selectorState.data.decisionSummary}</p>
              <p>Mode: {selectorState.data.mode} · Primary: {selectorState.data.primaryContextPackId ?? "none"}</p>
              <div className="grid gap-2 md:grid-cols-3">
                {selectorState.data.candidates.slice(0, 3).map((candidate) => (
                  <div key={candidate.contextPackId} className="rounded-md border bg-background/70 p-2">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-medium text-foreground">{candidate.title}</span>
                      <Badge variant={candidate.contextPackId === selectorState.data?.primaryContextPackId ? "default" : "secondary"}>{candidate.score}</Badge>
                    </div>
                    <p className="mt-1">{candidate.reasons[0]}</p>
                    {candidate.warnings[0] ? <p className="mt-1 text-amber-600">{candidate.warnings[0]}</p> : null}
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p>No selector result yet.</p>
          )}
        </CardContent>
      </Card>

      {!activePack ? (
        <p className="text-sm text-muted-foreground">
          No active context pack available. Go to <Link
            to={`/projects/${project.id}/context-packs`}
            className="underline text-primary"
          >
            Context Packs
          </Link>{" "}
          first.
        </p>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="text-sm flex items-center gap-2">
                <Brain size={14} /> Active Context Pack
              </CardTitle>
              <CardDescription>{activePack.title}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <p>Context Pack ID: {activePack.id}</p>
              <p>Source: {activePack.trust.source}</p>
              <p>Selected by automatic flow: {autoPrimaryContextPackId === activePack.id ? "Yes" : "No"}</p>
              <p>Active in workspace: {project.activeContextPackId === activePack.id ? "Yes" : "No"}</p>
              <div className="flex flex-wrap gap-2">
                <Badge variant="secondary">confidence {activePack.trust.confidence}%</Badge>
                <Badge variant="outline">approval {activePack.trust.approvalState}</Badge>
                <Badge variant="outline">last checked {new Date(activePack.trust.lastChecked).toLocaleString()}</Badge>
                {generationSource ? <Badge variant="outline">generated via {generationSource === "real" ? "backend" : "local"}</Badge> : null}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Generated prompt metadata</CardTitle>
              <CardDescription>Primary path: Active Context Pack -&gt; Prompt Builder -&gt; follow-up build.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <p>Target tool: {targetTool}</p>
              <p>Persona: {persona}</p>
              <p>Objective: {promptObjective}</p>
            </CardContent>
          </Card>

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={generatePrompt} disabled={isGenerating}>
              {isGenerating ? "Generating..." : "Generate prompt"}
            </Button>
            <Button
              variant="outline"
              aria-label="Generate and copy prompt"
              onClick={() => {
                if (promptText) {
                  navigator.clipboard.writeText(promptText);
                  showSuccess("Prompt copied to clipboard");
                }
              }}
              disabled={!promptText}
            >
              <Copy size={16} className="mr-2" />
              Copy prompt
            </Button>
          </div>

          {generationError ? <p className="text-sm text-destructive">{generationError}</p> : null}
          <Textarea value={promptText} readOnly className="min-h-40 font-mono text-xs" />
          <div className="border rounded-lg p-4 bg-muted/20 whitespace-pre-wrap text-sm">
            {promptText || "Click 'Generate prompt' to create a prompt from the selected context pack."}
          </div>
        </>
      )}
    </div>
  );
};

export default PromptGenerator;
