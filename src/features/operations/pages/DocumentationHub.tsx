"use client";

import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { BookOpen, BrainCircuit, CheckCircle2, FilePlus2, Library, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { PageHeader } from "@/components/ui/PageHeader";
import { Textarea } from "@/components/ui/textarea";
import { mockCurrentStateReports, mockDocumentationItems } from "@/shared/lib/mock-data";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { realClient } from "@/shared/api/realClient";
import { useProjectCurrentStateReportsData, useProjectDocumentationItemsData } from "@/shared/hooks/useProjectData";
import { useProject } from "@/shared/contexts/ProjectContext";
import { selectContextPacksLocally } from "@/shared/lib/contextPackSelector";
import type { DocumentationItem } from "@/shared/lib/model";
import { showError, showSuccess } from "@/utils/toast";
import CurrentStatePanel from "./CurrentStatePanel";

const requiredDocTypes = ["README", "Architecture", "Feature Specs", "API Contract", "Decision Log", "Release Notes", "Codex Instructions"];

const statusVariant = (status: string) => {
  if (status === "current" || status === "approved") return "default";
  if (status === "missing" || status === "outdated") return "destructive";
  return "secondary";
};

const DocumentationHub = () => {
  const navigate = useNavigate();
  const { projectId } = useParams();
  const { projects, contextPacks } = useProject();
  const liveDocumentation = useProjectDocumentationItemsData(projectId);
  const liveCurrentState = useProjectCurrentStateReportsData(projectId);
  const project = projects.find((item) => item.id === projectId);
  const [selectedId, setSelectedId] = useState<string | undefined>();
  const [localStatus, setLocalStatus] = useState<Record<string, DocumentationItem["status"]>>({});
  const [draftNotes, setDraftNotes] = useState("Add AI-generated summary, approval notes, and context-pack inclusion rationale.");

  const docs = (projectBrainClientMode === "real"
    ? liveDocumentation.data ?? []
    : [...(project?.starterDocumentationItems ?? []), ...mockDocumentationItems.filter((item) => item.projectId === projectId)])
    .map((item) => ({ ...item, status: localStatus[item.id] ?? item.status }));
  const selectedDoc = docs.find((item) => item.id === selectedId) ?? docs[0];
  const currentState = projectBrainClientMode === "real"
    ? liveCurrentState.data?.[0]
    : mockCurrentStateReports.find((item) => item.projectId === projectId);
  const covered = docs.filter((item) => item.status === "current" || item.status === "approved").length;
  const sourceCount = project?.sourceLibrary?.filter((item) => item.status !== "archived").length ?? 0;
  const mediaAssetCount = project?.mediaAssets?.length ?? 0;
  const coverage = docs.length ? Math.round((covered / docs.length) * 100) : 0;
  const documentationSelection = projectId
    ? selectContextPacksLocally(
        projectId,
        contextPacks,
        {
          mode: "documentation",
          intent: `${selectedDoc?.title ?? "Documentation"}. ${selectedDoc?.kind ?? ""}. ${draftNotes}`,
          targetType: "documentation",
          targetId: selectedDoc?.id,
          maxPacks: 3,
        },
        project?.activeContextPackId,
      )
    : undefined;

  const action = async (label: string, status?: DocumentationItem["status"]) => {
    if (!selectedDoc || !status) {
      showSuccess(`${label} queued; documentation truth is unchanged`);
      return;
    }
    if (projectBrainClientMode === "real" && projectId) {
      try {
        await realClient.documentation.updateDocumentationItem(projectId, selectedDoc.id, {
          status,
          approvalState: status === "approved" ? "approved" : "pending",
        });
        liveDocumentation.reload();
        showSuccess(`${label} saved`);
      } catch (error) {
        showError(error instanceof Error ? error.message : `${label} could not be saved`);
      }
      return;
    }
    setLocalStatus((state) => ({ ...state, [selectedDoc.id]: status }));
    showSuccess(`${label} queued as local preview; documentation truth is unchanged`);
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Documentation Hub"
        subtitle="Documentation is first-class project memory, with coverage, status and approval boundaries."
      />

      {liveDocumentation.isLoading && projectBrainClientMode === "real" ? <p className="text-sm text-muted-foreground">Loading live documentation…</p> : null}
      {liveDocumentation.error && projectBrainClientMode === "real" ? <p className="text-sm text-destructive" role="alert">{liveDocumentation.error.message}</p> : null}

      <Card className="border-l-4 border-l-blue-500">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BookOpen size={18} />
            Documentation coverage
          </CardTitle>
          <CardDescription>AI-generated docs stay pending until reviewed and approved.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
            <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Coverage</p><p className="text-2xl font-semibold">{coverage}%</p></div>
            <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Documents</p><p className="text-2xl font-semibold">{docs.length}</p></div>
            <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Needs review</p><p className="text-2xl font-semibold">{docs.length - covered}</p></div>
            <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Sources</p><p className="text-2xl font-semibold">{sourceCount}</p></div>
            <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Media</p><p className="text-2xl font-semibold">{mediaAssetCount}</p></div>
          </div>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-7">
            {requiredDocTypes.map((type) => {
              const doc = docs.find((item) => item.kind.toLowerCase().includes(type.toLowerCase().split(" ")[0]));
              return (
                <div key={type} className="rounded-md border p-2 text-sm">
                  <p className="font-medium">{type}</p>
                  <Badge variant={doc ? statusVariant(doc.status) : "destructive"}>{doc?.status ?? "missing"}</Badge>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>


      <Card className="border-l-4 border-l-emerald-500 bg-emerald-500/5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Library size={18} /> Source-backed documentation intake</CardTitle>
          <CardDescription>Original documents, links and screenshots are preserved in Source Library before they update documentation or context packs.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <p className="text-muted-foreground">{sourceCount} source items and {mediaAssetCount} media assets are currently available for documentation work.</p>
          <Button size="sm" variant="outline" asChild><Link to={`/projects/${projectId}/source-library`}>Open Source Library</Link></Button>
        </CardContent>
      </Card>

      <Card className="border-l-4 border-l-fuchsia-500 bg-fuchsia-500/5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><BrainCircuit size={18} /> Brainstorm documentation before generating it</CardTitle>
          <CardDescription>Use Brainstorm CPU when the structure, scope or angle of a document is still unclear.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => navigate(`/projects/${projectId}/brainstorm?scope=documentation&mode=structure&title=${encodeURIComponent(selectedDoc?.title ?? "Documentation structure")}&prompt=${encodeURIComponent((selectedDoc?.content ?? selectedDoc?.title ?? draftNotes) || "Plan the best documentation structure for this project area.")}`)}>Brainstorm selected doc</Button>
          <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/brainstorm?scope=documentation&mode=roadmap&title=${encodeURIComponent("Documentation roadmap")}&prompt=${encodeURIComponent("Find the missing, stale, overlapping or high-value documents this project needs next.")}`)}>Brainstorm documentation roadmap</Button>
        </CardContent>
      </Card>

      <Card className="border-dashed">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles size={18} />
            Automatic documentation context
          </CardTitle>
          <CardDescription>Documentation generation now uses the same selector discipline as Codex and handoff flows.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_220px]">
            <div>
              <p className="text-sm font-medium">{documentationSelection?.decisionSummary ?? "No context selection available."}</p>
              <p className="text-xs text-muted-foreground mt-1">Selected packs: {documentationSelection?.selectedContextPackIds.join(", ") || "none"}</p>
            </div>
            <div className="rounded-md border p-3">
              <p className="text-xs text-muted-foreground">Primary pack</p>
              <p className="text-sm font-semibold">{documentationSelection?.primaryContextPackId ?? "none"}</p>
            </div>
          </div>
          <div className="grid gap-2 md:grid-cols-3">
            {(documentationSelection?.candidates.slice(0, 3) ?? []).map((candidate) => (
              <div key={candidate.contextPackId} className="rounded-md border bg-muted/20 p-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium truncate">{candidate.title}</p>
                  <Badge variant="outline">{candidate.score}</Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-1">{candidate.reasons[0]}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_420px] gap-4">
        <div className="grid grid-cols-1 gap-4">
          {docs.map((item) => (
            <Card key={item.id} className={item.id === selectedDoc?.id ? "border-primary" : undefined} onClick={() => setSelectedId(item.id)}>
              <CardHeader>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <CardTitle className="text-base">{item.title}</CardTitle>
                    <CardDescription>{item.kind} - linked features: {item.linkedFeatureIds?.length ?? 0}</CardDescription>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <Badge variant={statusVariant(item.status)}>{item.status}</Badge>
                    <Badge variant="outline">{item.approvalState}</Badge>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="text-sm text-muted-foreground">
                  Last updated: {item.lastUpdated ?? "not available"} - Status source: {item.status === "AI-generated" ? "AI-generated" : "curated or pending"}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => action("Generate draft", "AI-generated")}>
                    <FilePlus2 size={14} className="mr-2" />
                    Generate draft
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => action("Update outdated doc", "AI-generated")}>Update draft</Button>
                  <Button size="sm" variant="outline" onClick={() => action(`Include in ${documentationSelection?.primaryContextPackId ?? "Context Pack"}`)}>Queue for context pack</Button>
                  <Button size="sm" onClick={() => action("Mark approved", "approved")}>
                    <CheckCircle2 size={14} className="mr-2" />
                    Mark approved
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Document detail / edit preview</CardTitle>
            <CardDescription>Draft edits remain review-gated until approved.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {selectedDoc ? (
              <>
                <div>
                  <p className="font-semibold">{selectedDoc.title}</p>
                  <p className="text-sm text-muted-foreground">{selectedDoc.kind} - {selectedDoc.status}</p>
                </div>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div className="rounded-md border p-2"><p className="text-xs text-muted-foreground">Approval</p><p>{selectedDoc.approvalState}</p></div>
                  <div className="rounded-md border p-2"><p className="text-xs text-muted-foreground">Generated</p><p>{selectedDoc.status === "AI-generated" ? "AI-generated" : "human/curated"}</p></div>
                  <div className="rounded-md border p-2"><p className="text-xs text-muted-foreground">Linked features</p><p>{selectedDoc.linkedFeatureIds?.length ?? 0}</p></div>
                  <div className="rounded-md border p-2"><p className="text-xs text-muted-foreground">Context pack</p><p>{selectedDoc.primaryContextPackId ?? documentationSelection?.primaryContextPackId ?? "queue available"}</p></div>
                </div>
                <label className="space-y-2 text-sm">
                  <span className="font-medium">Draft edit notes</span>
                  <Textarea value={draftNotes} onChange={(event) => setDraftNotes(event.target.value)} className="min-h-32" />
                </label>
                <div className="rounded-md border bg-muted/30 p-3 text-sm">
                  <p className="font-medium">Review boundary</p>
                  <p className="text-muted-foreground">Generated content must be approved before it counts as stable project documentation.</p>
                  <p className="text-muted-foreground mt-2">Selector rationale: {selectedDoc.contextSelectionSummary ?? documentationSelection?.decisionSummary ?? "not available"}</p>
                </div>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">No document selected.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <CurrentStatePanel report={currentState} />
    </div>
  );
};

export default DocumentationHub;
