"use client";

import { getUserFacingError } from "@/shared/lib/userFacingError";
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
    showSuccess("Prompt naar het klembord gekopieerd.");
  } catch {
    showError("Klembord niet beschikbaar. De gegenereerde prompt blijft hieronder zichtbaar.");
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
      showError("Er is geen actief contextpakket beschikbaar om een prompt te genereren.");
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
        showSuccess("Prompt gegenereerd via het echte R4-endpoint van de backend.");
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
          showSuccess("Prompt gegenereerd uit het lokale voorbeeld van het contextpakket.");
        } else {
          showError(result.message ?? "Prompt genereren is mislukt.");
        }
      }
    } catch (error) {
      showError(getUserFacingError(error, "Prompt genereren is mislukt."));
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <Card>
      <CardHeader className={compact ? "pb-2" : undefined}>
        <CardTitle className="flex items-center gap-2 text-base">
          <WandSparkles size={16} /> {"Systeemcontext → Prompt-pilot"}
        </CardTitle>
        <CardDescription>
          Toont het overdrachtspad met context voorop, zonder de standaardgegevensbron van de app te wijzigen.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={isRealMode ? "default" : "secondary"}>{isRealMode ? "Live gegevens" : "Lokaal voorbeeld"}</Badge>
          {lastSource ? <Badge variant="outline">Laatst gegenereerd via {lastSource === "real" ? "backend" : "preview"}</Badge> : null}
          {isRealMode && realPacks.isLoading ? <Badge variant="outline">Pakketten laden</Badge> : null}
          {isRealMode && realPacks.error ? <Badge variant="destructive">{realPacks.error.message}</Badge> : null}
        </div>

        <div className="pb-tile p-3">
          <div className="flex items-center gap-2 font-medium">
            <FileStack size={14} /> {activePack?.title ?? "Geen actief contextpakket"}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {activePack
              ? `${activePack.summary} | ${activePack.featureIds?.length ?? 0} functies | ${activePack.evidence.length} bewijsverwijzingen`
              : "Maak of kies een contextpakket voordat je een prompt genereert."}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {isRealMode ? (
            <Button variant="outline" size="sm" onClick={realPacks.reload}>
              <RotateCw size={14} className="mr-1" /> Contextpakketten opnieuw laden
            </Button>
          ) : null}
          <Button size="sm" onClick={generatePrompt} disabled={!activePack || isGenerating}>
            {isGenerating ? "Bezig met genereren…" : "Prompt genereren"}
          </Button>
          <Button size="sm" variant="outline" onClick={() => copyToClipboard(promptText)} disabled={!promptText}>
            <Copy size={14} className="mr-1" /> Prompt kopiëren
          </Button>
        </div>

        {promptText ? (
          <pre className="max-h-72 overflow-auto rounded-md bg-muted p-3 text-xs whitespace-pre-wrap">{promptText}</pre>
        ) : (
          <p className="text-xs text-muted-foreground">
            {"Genereer een prompt om het pad te controleren: actief contextpakket → prompt of Codex-taak."}
          </p>
        )}
      </CardContent>
    </Card>
  );
};

export default RuntimeContextPromptPilot;
