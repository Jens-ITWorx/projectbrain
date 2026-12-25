"use client";

import { valueLabel } from "@/shared/lib/valueLabels";
import { getUserFacingError } from "@/shared/lib/userFacingError";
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
  const [draftNotes, setDraftNotes] = useState("Voeg een door AI gegenereerde samenvatting, goedkeuringsnotities en de reden voor opname in het contextpakket toe.");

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
      showSuccess(`${label} in wachtrij gezet; de vastgestelde documentatie is ongewijzigd`);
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
        showError(getUserFacingError(error, `${label} kon niet worden opgeslagen`));
      }
      return;
    }
    setLocalStatus((state) => ({ ...state, [selectedDoc.id]: status }));
    showSuccess(`${label} als lokaal voorbeeld in wachtrij gezet; de vastgestelde documentatie is ongewijzigd`);
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Documentatie"
        subtitle="Documentatie is volwaardig projectgeheugen, met dekking, status en goedkeuringsgrenzen."
      />

      {liveDocumentation.isLoading && projectBrainClientMode === "real" ? <p className="text-sm text-muted-foreground">Live documentatie laden…</p> : null}
      {liveDocumentation.error && projectBrainClientMode === "real" ? <p className="text-sm text-destructive" role="alert">{liveDocumentation.error.message}</p> : null}

      <Card className="">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BookOpen size={18} />
            Dekking van documentatie
          </CardTitle>
          <CardDescription>Door AI gegenereerde documenten blijven in afwachting totdat ze beoordeeld en goedgekeurd zijn.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
            <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Dekking</p><p className="text-2xl font-semibold">{coverage}%</p></div>
            <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Documenten</p><p className="text-2xl font-semibold">{docs.length}</p></div>
            <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Beoordeling nodig</p><p className="text-2xl font-semibold">{docs.length - covered}</p></div>
            <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Bronnen</p><p className="text-2xl font-semibold">{sourceCount}</p></div>
            <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Media</p><p className="text-2xl font-semibold">{mediaAssetCount}</p></div>
          </div>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-7">
            {requiredDocTypes.map((type) => {
              const doc = docs.find((item) => item.kind.toLowerCase().includes(type.toLowerCase().split(" ")[0]));
              return (
                <div key={type} className="pb-tile p-2 text-sm">
                  <p className="font-medium">{type}</p>
                  <Badge variant={doc ? statusVariant(doc.status) : "destructive"}>{doc?.status ?? "missing"}</Badge>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>


      <Card className="">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Library size={18} /> Documentatie-invoer op basis van bronnen</CardTitle>
          <CardDescription>Originele documenten, links en schermafbeeldingen worden bewaard in Bronnen voordat ze documentatie of contextpakketten bijwerken.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <p className="text-muted-foreground">{sourceCount} bronitems en {mediaAssetCount} mediabestanden zijn nu beschikbaar voor documentatiewerk.</p>
          <Button size="sm" variant="outline" asChild><Link to={`/projects/${projectId}/source-library`}>Bronnen openen</Link></Button>
        </CardContent>
      </Card>

      <Card className="">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><BrainCircuit size={18} /> Brainstorm over documentatie voordat je die genereert</CardTitle>
          <CardDescription>Gebruik Brainstorm als de structuur, reikwijdte of invalshoek van een document nog onduidelijk is.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => navigate(`/projects/${projectId}/brainstorm?scope=documentation&mode=structure&title=${encodeURIComponent(selectedDoc?.title ?? "Documentatiestructuur")}&prompt=${encodeURIComponent((selectedDoc?.content ?? selectedDoc?.title ?? draftNotes) || "Bepaal de beste documentatiestructuur voor dit projectgebied.")}`)}>Brainstorm over gekozen document</Button>
          <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/brainstorm?scope=documentation&mode=roadmap&title=${encodeURIComponent("Documentatieroadmap")}&prompt=${encodeURIComponent("Zoek de ontbrekende, verouderde, overlappende of waardevolle documenten die dit project hierna nodig heeft.")}`)}>Brainstorm over documentatieroadmap</Button>
        </CardContent>
      </Card>

      <Card className="border-dashed">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles size={18} />
            Automatische documentatiecontext
          </CardTitle>
          <CardDescription>Het genereren van documentatie gebruikt nu dezelfde selectieregels als Codex en overdrachten.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_220px]">
            <div>
              <p className="text-sm font-medium">{documentationSelection?.decisionSummary ?? "Geen contextselectie beschikbaar."}</p>
              <p className="text-xs text-muted-foreground mt-1">Gekozen pakketten: {documentationSelection?.selectedContextPackIds.join(", ") || "none"}</p>
            </div>
            <div className="pb-tile p-3">
              <p className="text-xs text-muted-foreground">Primair pakket</p>
              <p className="text-sm font-semibold">{documentationSelection?.primaryContextPackId ?? "none"}</p>
            </div>
          </div>
          <div className="grid gap-2 md:grid-cols-3">
            {(documentationSelection?.candidates.slice(0, 3) ?? []).map((candidate) => (
              <div key={candidate.contextPackId} className="pb-tile p-3 text-sm">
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
                    <CardDescription>{valueLabel(item.kind)} - gekoppelde functies: {item.linkedFeatureIds?.length ?? 0}</CardDescription>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <Badge variant={statusVariant(item.status)}>{item.status}</Badge>
                    <Badge variant="outline">{item.approvalState}</Badge>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="text-sm text-muted-foreground">
                  Laatst bijgewerkt: {item.lastUpdated ?? "niet beschikbaar"} - Statusbron: {item.status === "AI-generated" ? "AI-generated" : "samengesteld of in afwachting"}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => action("Concept genereren", "AI-generated")}>
                    <FilePlus2 size={14} className="mr-2" />
                    Concept genereren
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => action("Verouderd document bijwerken", "AI-generated")}>Concept bijwerken</Button>
                  <Button size="sm" variant="outline" onClick={() => action(`Opnemen in ${documentationSelection?.primaryContextPackId ?? "Context Pack"}`)}>In wachtrij voor contextpakket zetten</Button>
                  <Button size="sm" onClick={() => action("Markeren als goedgekeurd", "approved")}>
                    <CheckCircle2 size={14} className="mr-2" />
                    Markeren als goedgekeurd
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Documentdetails / voorbeeld van bewerking</CardTitle>
            <CardDescription>Conceptwijzigingen blijven achter de beoordelingspoort tot ze goedgekeurd zijn.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {selectedDoc ? (
              <>
                <div>
                  <p className="font-semibold">{selectedDoc.title}</p>
                  <p className="text-sm text-muted-foreground">{valueLabel(selectedDoc.kind)} - {valueLabel(selectedDoc.status)}</p>
                </div>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div className="pb-tile p-2"><p className="text-xs text-muted-foreground">Goedkeuring</p><p>{valueLabel(selectedDoc.approvalState)}</p></div>
                  <div className="pb-tile p-2"><p className="text-xs text-muted-foreground">Gegenereerd</p><p>{selectedDoc.status === "AI-generated" ? "AI-generated" : "human/curated"}</p></div>
                  <div className="pb-tile p-2"><p className="text-xs text-muted-foreground">Gekoppelde functies</p><p>{selectedDoc.linkedFeatureIds?.length ?? 0}</p></div>
                  <div className="pb-tile p-2"><p className="text-xs text-muted-foreground">Contextpakket</p><p>{selectedDoc.primaryContextPackId ?? documentationSelection?.primaryContextPackId ?? "wachtrij beschikbaar"}</p></div>
                </div>
                <label className="space-y-2 text-sm">
                  <span className="font-medium">Notities bij conceptwijzigingen</span>
                  <Textarea value={draftNotes} onChange={(event) => setDraftNotes(event.target.value)} className="min-h-32" />
                </label>
                <div className="pb-tile p-3 text-sm">
                  <p className="font-medium">Beoordelingsgrens</p>
                  <p className="text-muted-foreground">Gegenereerde inhoud moet worden goedgekeurd voordat het als stabiele projectdocumentatie telt.</p>
                  <p className="text-muted-foreground mt-2">Reden van selectie: {selectedDoc.contextSelectionSummary ?? documentationSelection?.decisionSummary ?? "niet beschikbaar"}</p>
                </div>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Geen document gekozen.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <CurrentStatePanel report={currentState} />
    </div>
  );
};

export default DocumentationHub;
