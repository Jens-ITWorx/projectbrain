"use client";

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
  <div className="text-xs text-muted-foreground space-y-1 border rounded-md p-3 bg-muted/20">
    <p>Source: <span className="text-foreground">{source}</span></p>
    <p>Confidence: <span className="text-foreground">{confidence}%</span></p>
    <p>Approval state: <span className="text-foreground">{approvalState}</span></p>
    <p>Last checked: <span className="text-foreground">{new Date(lastChecked).toLocaleString()}</span></p>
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
      goal: `Audit action for ${build.id}`,
      targetTool: "agent-review",
      persona: "delivery-engineer",
      expectedOutput: `Manual entry generated from build action: ${build.summary}`,
      idempotencyKey: `build-entry-${project.id}-${build.id}`,
    });

    if (result.success) {
      showSuccess(result.message || "Build journal action saved.");
    } else {
      showError(result.message || "Build journal action failed.");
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
      goal: "Manual build summary import",
      targetTool: "build-orchestrator",
      persona: "delivery-engineer",
      expectedOutput: "Build summary imported via UI action",
      idempotencyKey: `build-entry-${project.id}-manual-summary`,
    });

    if (result.success) {
      showSuccess(result.message || "Build summary created.");
    } else {
      showError(result.message || "Build summary creation failed.");
    }
  };

  const createRegressionMemory = (build: typeof visibleBuilds[number]) => {
    const result = createRegressionFromBuildMock({
      projectId: build.projectId,
      buildId: build.id,
      affectedFeatureIds: build.regressionsIntroduced.flatMap((entry) => entry.linkedFeatureIds),
      ruleTitle: `Generated from ${build.buildNumber}`,
      typicalCause: build.summary,
      idempotencyKey: `regression-build-${build.id}`,
    });

    if (result.success) {
      showSuccess(result.message || "Regression memory created from build.");
    } else {
      showError(result.message || "Regression conversion failed.");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Build Journal"
        subtitle="Central log for build-run previews, linked to context packs and checks."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link to={`/projects/${project.id}/brainstorm?scope=research&mode=stress-test&title=${encodeURIComponent("Build and release risks")}&prompt=${encodeURIComponent("Brainstorm likely build, regression, validation, and release risks for the current project state.")}`}>
                <BrainCircuit size={14} className="mr-2" />
                Brainstorm build risks
              </Link>
            </Button>
            <Button variant="outline" size="sm" onClick={createManualBuildEntry}>
              <PackageOpen size={14} className="mr-2" />
              Import build summary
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
            <CardTitle className="text-sm text-muted-foreground">Active context pack</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="font-semibold">{activePack?.title ?? "none"}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Last run</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-sm flex items-center gap-2 text-muted-foreground">
              <CalendarClock size={14} />
              {visibleBuilds[0]?.createdAt ? new Date(visibleBuilds[0].createdAt).toLocaleString() : "No builds yet"}
            </div>
          </CardContent>
        </Card>
      </div>

      {visibleBuilds.length === 0 ? (
        <div className="text-center py-12 border border-dashed rounded-xl text-muted-foreground">
          <p className="text-sm font-semibold">No build runs yet.</p>
          <p className="text-sm mt-2">Import or create a build summary to populate the build journal.</p>
          <div className="mt-3">
            <Button variant="outline" size="sm" onClick={createManualBuildEntry}>
              Import build summary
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
                    {build.status}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid md:grid-cols-2 gap-3">
                  <div className="text-sm space-y-1">
                    <p>Agent: {build.agent}</p>
                    <p>Target tool: {build.targetTool}</p>
                    <p>Persona: {build.persona}</p>
                    <p>Expected output: {build.expectedOutput}</p>
                    <p>Goal: {build.goal}</p>
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Prompt/context pack</p>
                    <p className="text-xs text-muted-foreground">
                      {build.promptContextPackId ?? "none"}
                    </p>
                    {build.contextSelectionSummary ? (
                      <div className="mt-2 rounded-md border bg-muted/20 p-2 text-xs text-muted-foreground">
                        <div className="flex items-center gap-1 font-medium text-foreground">
                          <Sparkles size={12} />
                          Automatic build context
                        </div>
                        <p className="mt-1">{build.contextSelectionSummary}</p>
                        <p className="mt-1">Selected: {build.selectedContextPackIds?.join(", ") || build.promptContextPackId || "none"}</p>
                      </div>
                    ) : null}
                    {build.promptContextPackId ? (
                      <Link className="text-xs underline" to={`/projects/${project.id}/context-packs/${build.promptContextPackId}`}>
                        open context pack
                      </Link>
                    ) : null}
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <div>
                    <p className="text-sm font-semibold mb-1">Files changed</p>
                    <ul className="text-xs text-muted-foreground pl-4 list-disc">
                      {build.filesChanged.map((file) => <li key={file}>{file}</li>)}
                    </ul>
                  </div>
                  <div>
                    <p className="text-sm font-semibold mb-1">Regressions introduced</p>
                    {build.regressionsIntroduced.length === 0 ? (
                      <p className="text-xs text-muted-foreground">No regressions reported.</p>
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
                    {importedBuilds[build.id] ? "Build summary imported" : "Import build summary"}
                  </Button>
                  <Button
                    variant={extractedBuilds[build.id] ? "secondary" : "outline"}
                    size="sm"
                    onClick={() => toggleExtracted(build.id, build.summary)}
                  >
                    <History size={14} className="mr-2" />
                    {extractedBuilds[build.id] ? "Lessons extracted" : "Extract lessons"}
                  </Button>
                  <Button
                    size="sm"
                    asChild
                  >
                    <Link to={`/projects/${project.id}/prompts?contextPackId=${build.promptContextPackId ?? ""}`}>Create follow-up prompt</Link>
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => createRegressionMemory(build)}
                  >
                    <FolderKanban size={14} className="mr-2" />
                    Create regression memory
                  </Button>
                </div>

                <div>
                  <p className="text-sm font-semibold mb-1">Lessons</p>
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
