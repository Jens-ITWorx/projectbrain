"use client";

import { valueLabel } from "@/shared/lib/valueLabels";
import React from "react";
import { Link } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, Badge, Button } from "@/components/ui";
import { PageHeader } from "@/components/ui/PageHeader";
import { ProjectRouteFallback } from "@/shared/components/ProjectRouteFallback";
import { useProject } from "@/shared/contexts/ProjectContext";
import { BrainCircuit, CalendarClock, CheckCircle2, FolderKanban, History, PackageOpen, Sparkles } from "lucide-react";
import { createBuildJournalEntryMock, createRegressionFromBuildMock } from "@/shared/lib/projectbrainActions";
import { showError, showSuccess } from "@/utils/toast";

const TrustPanel = ({
  source,
  confidence,
  approvalState,
  lastChecked,
}: {
  source: string;
  confidence: number;
  approvalState: string;
  lastChecked: string;
}) => (
  <div className="pb-tile text-xs text-muted-foreground space-y-1 p-3">
    <p>Bron: <span className="text-foreground">{source}</span></p>
    <p>Zekerheid: <span className="text-foreground">{confidence}%</span></p>
    <p>Goedkeuringsstatus: <span className="text-foreground">{approvalState}</span></p>
    <p>Laatst gecontroleerd: <span className="text-foreground">{new Date(lastChecked).toLocaleString()}</span></p>
  </div>
);

const BuildJournal = () => {
  const { projects, activeProjectId, builds, contextPacks } = useProject();
  const project = projects.find((item) => item.id === activeProjectId);
  const [importedBuilds, setImportedBuilds] = React.useState<Record<string, boolean>>({});
  const [extractedBuilds, setExtractedBuilds] = React.useState<Record<string, boolean>>({});

  if (!project) return <ProjectRouteFallback projectId={activeProjectId} />;

  const activePack = contextPacks.find((pack) => pack.id === project.activeContextPackId);
  const visibleBuilds = builds.filter((build) => build.projectId === project.id);

  const createBuildEntry = (build: { id: string; summary: string }) => {
    const result = createBuildJournalEntryMock({
      projectId: project.id,
      goal: `Auditactie voor ${build.id}`,
      targetTool: "agent-review",
      persona: "delivery-engineer",
      expectedOutput: `Handmatige invoer gegenereerd vanuit buildactie: ${build.summary}`,
      idempotencyKey: `build-entry-${project.id}-${build.id}`,
    });

    if (result.success) {
      showSuccess(result.message || "Actie in het buildlogboek opgeslagen.");
    } else {
      showError(result.message || "Actie in het buildlogboek mislukt.");
    }
  };

  const toggleImported = (id: string, summary: string) => {
    setImportedBuilds((state) => ({ ...state, [id]: !state[id] }));
    createBuildEntry({ id, summary });
  };

  const toggleExtracted = (id: string, summary: string) => {
    setExtractedBuilds((state) => ({ ...state, [id]: !state[id] }));
    createBuildEntry({ id, summary });
  };

  const createManualBuildEntry = () => {
    const result = createBuildJournalEntryMock({
      projectId: project.id,
      goal: "Handmatige import van buildsamenvatting",
      targetTool: "build-orchestrator",
      persona: "delivery-engineer",
      expectedOutput: "Buildsamenvatting geïmporteerd via actie in de interface",
      idempotencyKey: `build-entry-${project.id}-manual-summary`,
    });

    if (result.success) {
      showSuccess(result.message || "Buildsamenvatting gemaakt.");
    } else {
      showError(result.message || "Buildsamenvatting maken mislukt.");
    }
  };

  const createRegressionMemory = (build: typeof visibleBuilds[number]) => {
    const result = createRegressionFromBuildMock({
      projectId: build.projectId,
      buildId: build.id,
      affectedFeatureIds: build.regressionsIntroduced.flatMap((entry) => entry.linkedFeatureIds),
      ruleTitle: `Gegenereerd vanuit ${build.buildNumber}`,
      typicalCause: build.summary,
      idempotencyKey: `regression-build-${build.id}`,
    });

    if (result.success) {
      showSuccess(result.message || "Regressie vastgelegd vanuit build.");
    } else {
      showError(result.message || "Regressie omzetten mislukt.");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Buildlogboek"
        subtitle="Centraal logboek voor voorbeelden van builduitvoeringen, gekoppeld aan contextpakketten en controles."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link to={`/projects/${project.id}/brainstorm?scope=research&mode=stress-test&title=${encodeURIComponent("Build- en releaserisico's")}&prompt=${encodeURIComponent("Brainstorm over waarschijnlijke risico's voor build, regressie, controle en release in de huidige projecttoestand.")}`}>
                <BrainCircuit size={14} className="mr-2" />
                Buildrisico's brainstormen
              </Link>
            </Button>
            <Button variant="outline" size="sm" onClick={createManualBuildEntry}>
              <PackageOpen size={14} className="mr-2" />
              Buildsamenvatting importeren
            </Button>
          </div>
        }
      />

      <div className="grid md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Builds</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{visibleBuilds.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Actief contextpakket</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="font-semibold">{activePack?.title ?? "none"}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Laatste uitvoering</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-sm flex items-center gap-2 text-muted-foreground">
              <CalendarClock size={14} />
              {visibleBuilds[0]?.createdAt ? new Date(visibleBuilds[0].createdAt).toLocaleString() : "Nog geen builds"}
            </div>
          </CardContent>
        </Card>
      </div>

      {visibleBuilds.length === 0 ? (
        <div className="text-center py-12 border border-dashed rounded-xl text-muted-foreground">
          <p className="text-sm font-semibold">Nog geen builduitvoeringen.</p>
          <p className="text-sm mt-2">Importeer of maak een buildsamenvatting om het buildlogboek te vullen.</p>
          <div className="mt-3">
            <Button variant="outline" size="sm" onClick={createManualBuildEntry}>
              Buildsamenvatting importeren
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleBuilds.map((build) => (
            <Card key={build.id}>
              <CardHeader>
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <CardTitle className="text-lg">{build.buildNumber}</CardTitle>
                    <CardDescription>{build.goal}</CardDescription>
                  </div>
                  <Badge variant={build.status === "success" ? "default" : build.status === "failed" ? "destructive" : "secondary"}>
                    {valueLabel(build.status)}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid md:grid-cols-2 gap-3">
                  <div className="text-sm space-y-1">
                    <p>Agent: {build.agent}</p>
                    <p>Doeltool: {build.targetTool}</p>
                    <p>Persona: {build.persona}</p>
                    <p>Verwachte uitvoer: {build.expectedOutput}</p>
                    <p>Doel: {build.goal}</p>
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Prompt/contextpakket</p>
                    <p className="text-xs text-muted-foreground">
                      {build.promptContextPackId ?? "none"}
                    </p>
                    {build.contextSelectionSummary ? (
                      <div className="pb-tile mt-2 p-2 text-xs text-muted-foreground">
                        <div className="flex items-center gap-1 font-medium text-foreground">
                          <Sparkles size={12} />
                          Automatische buildcontext
                        </div>
                        <p className="mt-1">{build.contextSelectionSummary}</p>
                        <p className="mt-1">Gekozen: {build.selectedContextPackIds?.join(", ") || build.promptContextPackId || "none"}</p>
                      </div>
                    ) : null}
                    {build.promptContextPackId ? (
                      <Link className="text-xs underline" to={`/projects/${project.id}/context-packs/${build.promptContextPackId}`}>
                        contextpakket openen
                      </Link>
                    ) : null}
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <div>
                    <p className="text-sm font-semibold mb-1">Gewijzigde bestanden</p>
                    <ul className="text-xs text-muted-foreground pl-4 list-disc">
                      {build.filesChanged.map((file) => <li key={file}>{file}</li>)}
                    </ul>
                  </div>
                  <div>
                    <p className="text-sm font-semibold mb-1">Geïntroduceerde regressies</p>
                    {build.regressionsIntroduced.length === 0 ? (
                      <p className="text-xs text-muted-foreground">Geen regressies gemeld.</p>
                    ) : (
                      <ul className="text-xs text-muted-foreground pl-4 list-disc">
                        {build.regressionsIntroduced.map((item) => <li key={item.title}>{item.title}</li>)}
                      </ul>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <TrustPanel
                    source={build.trust.source}
                    confidence={build.trust.confidence}
                    approvalState={build.trust.approvalState}
                    lastChecked={build.trust.lastChecked}
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => toggleImported(build.id, build.summary)}
                  >
                    <CheckCircle2 size={14} className="mr-2" />
                    {importedBuilds[build.id] ? "Buildsamenvatting geïmporteerd" : "Buildsamenvatting importeren"}
                  </Button>
                  <Button
                    variant={extractedBuilds[build.id] ? "secondary" : "outline"}
                    size="sm"
                    onClick={() => toggleExtracted(build.id, build.summary)}
                  >
                    <History size={14} className="mr-2" />
                    {extractedBuilds[build.id] ? "Geëxtraheerde lessen" : "Lessen ophalen"}
                  </Button>
                  <Button
                    size="sm"
                    asChild
                  >
                    <Link to={`/projects/${project.id}/prompts?contextPackId=${build.promptContextPackId ?? ""}`}>Vervolgprompt maken</Link>
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => createRegressionMemory(build)}
                  >
                    <FolderKanban size={14} className="mr-2" />
                    Regressie vastleggen
                  </Button>
                </div>

                <div>
                  <p className="text-sm font-semibold mb-1">Lessen</p>
                  <ul className="text-xs text-muted-foreground pl-4 list-disc">
                    {build.lessonsLearned.map((lesson) => <li key={lesson}>{lesson}</li>)}
                  </ul>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export default BuildJournal;
