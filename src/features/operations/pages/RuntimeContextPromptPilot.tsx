"use client";

import React from "react";
import { Copy, FileStack, RotateCw, WandSparkles } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { useProject } from "@/shared/contexts/ProjectContext";
import { projectBrainClientMode } from "@/shared/api/projectBrainClientMode";
import { realClient } from "@/shared/api/realClient";
import { useProjectContextPacksData } from "@/shared/hooks/useProjectData";
import { generatePromptFromContextPackMock } from "@/shared/lib/projectbrainActions";
import { showError, showSuccess } from "@/utils/toast";

type RuntimeContextPromptPilotProps = {
  projectId?: string;
  compact?: boolean;
};

const copyToClipboard = async (value: string) => {
  try {
    await navigator.clipboard.writeText(value);
    showSuccess("Prompt copied to clipboard.");
  } catch {
    showError("Clipboard unavailable. The generated prompt remains visible below.");
  }
};

const RuntimeContextPromptPilot = ({ projectId, compact }: RuntimeContextPromptPilotProps) => {
  const { projects, contextPacks } = useProject();
  const activeProject = projects.find((project) => project.id === projectId) ?? projects[0];
  const isRealMode = projectBrainClientMode === "real";
  const realPacks = useProjectContextPacksData(activeProject?.id);
  const packs = isRealMode
    ? realPacks.data ?? []
    : contextPacks.filter((pack) => pack.projectId === activeProject?.id);
  const activePack = packs.find((pack) => pack.id === activeProject?.activeContextPackId) ?? packs[0];

  const [promptText, setPromptText] = React.useState("");
  const [isGenerating, setIsGenerating] = React.useState(false);
  const [lastSource, setLastSource] = React.useState<"real" | "preview" | undefined>();

  const generatePrompt = async () => {
    if (!activeProject || !activePack) {
      showError("No active context pack is available for prompt generation.");
      return;
    }

    setIsGenerating(true);
    try {
      if (isRealMode) {
        const response = await realClient.prompts.generatePromptFromContextPack({
          projectId: activeProject.id,
          contextPackId: activePack.id,
          targetTool: "codex",
          persona: "developer",
          objective: "Produce a runtime-focused implementation task from the active context pack.",
        });
        setPromptText(response.data.generatedText);
        setLastSource("real");
        showSuccess("Prompt generated through the real backend R4 endpoint.");
      } else {
        const result = generatePromptFromContextPackMock({
          projectId: activeProject.id,
          contextPackId: activePack.id,
          targetTool: "codex",
          persona: "developer",
          objective: "Produce a runtime-focused implementation task from the active context pack.",
        });

        if (result.success) {
          setPromptText(result.data?.generatedText ?? "");
          setLastSource("preview");
          showSuccess("Prompt generated from the local preview context pack.");
        } else {
          showError(result.message ?? "Prompt generation failed.");
        }
      }
    } catch (error) {
      showError(error instanceof Error ? error.message : "Prompt generation failed.");
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <Card>
      <CardHeader className={compact ? "pb-2" : undefined}>
        <CardTitle className="flex items-center gap-2 text-base">
          <WandSparkles size={16} /> {"Runtime Context -> Prompt Pilot"}
        </CardTitle>
        <CardDescription>
          Proves the context-first handoff path without changing the default app data source.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={isRealMode ? "default" : "secondary"}>{isRealMode ? "Live data" : "Local preview"}</Badge>
          {lastSource ? <Badge variant="outline">Last generated via {lastSource === "real" ? "backend" : "preview"}</Badge> : null}
          {isRealMode && realPacks.isLoading ? <Badge variant="outline">Loading packs</Badge> : null}
          {isRealMode && realPacks.error ? <Badge variant="destructive">{realPacks.error.message}</Badge> : null}
        </div>

        <div className="rounded-lg border bg-muted/20 p-3">
          <div className="flex items-center gap-2 font-medium">
            <FileStack size={14} /> {activePack?.title ?? "No active context pack"}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {activePack
              ? `${activePack.summary} | ${activePack.featureIds?.length ?? 0} features | ${activePack.evidence.length} evidence refs`
              : "Create or select a context pack before generating a runtime prompt."}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {isRealMode ? (
            <Button variant="outline" size="sm" onClick={realPacks.reload}>
              <RotateCw size={14} className="mr-1" /> Reload context packs
            </Button>
          ) : null}
          <Button size="sm" onClick={generatePrompt} disabled={!activePack || isGenerating}>
            {isGenerating ? "Generating..." : "Generate runtime prompt"}
          </Button>
          <Button size="sm" variant="outline" onClick={() => copyToClipboard(promptText)} disabled={!promptText}>
            <Copy size={14} className="mr-1" /> Copy prompt
          </Button>
        </div>

        {promptText ? (
          <pre className="max-h-72 overflow-auto rounded-md bg-muted p-3 text-xs whitespace-pre-wrap">{promptText}</pre>
        ) : (
          <p className="text-xs text-muted-foreground">
            {"Generate a prompt to verify the path: Active Context Pack -> Prompt/Codex task."}
          </p>
        )}
      </CardContent>
    </Card>
  );
};

export default RuntimeContextPromptPilot;
