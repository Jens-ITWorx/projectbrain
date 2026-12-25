"use client";

import { valueLabel } from "@/shared/lib/valueLabels";
import { getUserFacingError } from "@/shared/lib/userFacingError";
import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Brain, Inbox, Library, Loader2, Send } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Label } from "@/components/ui";
import { PageHeader } from "@/components/ui/PageHeader";
import { Textarea } from "@/components/ui/textarea";
import type { CaptureClassification } from "@/shared/lib/model";
import { capturePreviewFor, useOperationRuntime } from "../lib/operationRuntime";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { realClient } from "@/shared/api/realClient";
import { useProjectCaptureItemsData, useProjectReviewQueueData } from "@/shared/hooks/useProjectData";
import { showError, showSuccess } from "@/utils/toast";

const captureTypes = ["note", "idea", "bug", "build summary", "codex output", "chatgpt output", "error log", "doc snippet"];
const flowStates = ["captured", "classified", "sent_to_review", "ignored"] as const;

const toBackendCaptureType = (value: string) => value.replaceAll(" ", "_") as "note" | "idea" | "bug" | "build_summary" | "codex_output" | "chatgpt_output" | "error_log" | "docs_snippet";

const classifications: CaptureClassification[] = [
  "feature candidate",
  "bug",
  "task",
  "decision",
  "memory rule",
  "assumption",
  "open question",
  "research item",
  "risk",
  "knowledge item",
  "documentation update",
];

const CaptureCenter = () => {
  const { projectId } = useParams();
  const isRealMode = projectBrainClientMode === "real";
  const [captureType, setCaptureType] = useState(captureTypes[0]);
  const [draft, setDraft] = useState("");
  const [busyId, setBusyId] = useState<string>();
  const { captureItems, addCapture, classifyCapture, ignoreCapture, sendCaptureToReview, reviewItems } = useOperationRuntime(projectId);
  const realCaptures = useProjectCaptureItemsData(projectId);
  const realReviews = useProjectReviewQueueData(projectId);

  const localProjectItems = captureItems.filter((item) => item.projectId === projectId);
  const projectItems = (isRealMode ? realCaptures.data ?? [] : localProjectItems) as typeof localProjectItems;
  const preview = useMemo(() => capturePreviewFor(captureType, draft), [captureType, draft]);
  const linkedReviewCount = projectItems.filter((item) => item.flowState === "sent_to_review").length;

  const handleAddCapture = async () => {
    if (!draft.trim()) {
      showError("Vul eerst iets in om vast te leggen");
      return;
    }

    if (isRealMode && projectId) {
      setBusyId("create");
      try {
        await realClient.capture.createCaptureItem(projectId, {
          type: toBackendCaptureType(captureType),
          content: draft,
          source: "capture-center",
        });
        await realCaptures.reload();
        setDraft("");
        showSuccess("Vastlegging opgeslagen via de live API");
      } catch (error) {
        showError(getUserFacingError(error, "De vastlegging kon niet worden opgeslagen."));
      } finally {
        setBusyId(undefined);
      }
      return;
    }

    addCapture({ type: captureType, content: draft });
    setDraft("");
    showSuccess("Vastlegging toegevoegd aan de blijvende lokale inbox");
  };

  const action = async (item: typeof projectItems[number], label: string, flowState: (typeof flowStates)[number], classification?: CaptureClassification) => {
    if (isRealMode && projectId) {
      setBusyId(item.id);
      try {
        if (flowState === "classified") await realClient.capture.classifyCaptureItem(projectId, item.id);
        if (flowState === "sent_to_review") {
          await realClient.capture.sendCaptureToReview(projectId, item.id);
          await realReviews.reload();
        }
        await realCaptures.reload();
        showSuccess(`${label} opgeslagen via de live API`);
      } catch (error) {
        showError(getUserFacingError(error, `${label} kon niet worden opgeslagen.`));
      } finally {
        setBusyId(undefined);
      }
      return;
    }

    if (flowState === "classified") classifyCapture(item.id, classification);
    if (flowState === "ignored") ignoreCapture(item.id);
    if (flowState === "sent_to_review") sendCaptureToReview(item.id, classification);
    showSuccess(`${label} heeft de gedeelde lokale toestand bijgewerkt`);
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Vastleggen"
        subtitle="Centrale inbox voor ruwe notities, AI-uitvoer, buildsamenvattingen, fouten en documentatiefragmenten."
      />

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
          <div>
            <p className="font-semibold">Gegevensbron voor vastleggen</p>
            <p className="text-muted-foreground">{isRealMode ? "In live modus worden vastleggingen via de backend gemaakt, ingedeeld en verstuurd." : "Lokale modus: vastleggingen blijven in de opslag van je browser."}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={isRealMode ? "default" : "outline"}>{isRealMode ? "Live gegevens" : "Lokale modus"}</Badge>
            <Button size="sm" variant="outline" asChild><Link to={`/projects/${projectId}/source-library`}><Library size={14} className="mr-2" /> Bronnen</Link></Button>
            {isRealMode ? <Button size="sm" variant="outline" onClick={() => realCaptures.reload()}>Opnieuw laden</Button> : null}
          </div>
        </CardContent>
      </Card>

      <Card className="">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Inbox size={18} />
            Leg alles vast
          </CardTitle>
          <CardDescription>Vastgelegde invoer wordt eerst ingedeeld en daarna naar Beoordelingen gestuurd voordat het vastgestelde projectkennis kan worden.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-sm">
            {["Ruwe invoer", "Voorbeeld van AI-indeling", "Kandidaat voor beoordeling"].map((step, index) => (
              <div key={step} className="pb-tile p-3">
                <p className="text-xs font-semibold text-muted-foreground">Stap {index + 1}</p>
                <p>{step}</p>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-3">
            <Label className="sr-only" htmlFor="capture-type">Type vastlegging</Label>
            <select
              id="capture-type"
              value={captureType}
              onChange={(event) => setCaptureType(event.target.value)}
              className="h-10 rounded-md border bg-background px-3 text-sm"
              aria-label="Type vastlegging"
            >
              {captureTypes.map((type) => <option key={type} value={type}>{valueLabel(type)}</option>)}
            </select>
            <div>
              <Label className="sr-only" htmlFor="capture-content">Inhoud van vastlegging</Label>
              <Textarea
                id="capture-content"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Plak een notitie, buildsamenvatting, Codex-uitvoer, foutlog of documentatiefragment..."
                className="min-h-28"
              />
            </div>
          </div>
          <div className="pb-tile flex flex-wrap items-center justify-between gap-3 p-3">
            <div>
              <p className="text-xs text-muted-foreground">Voorbeeld van AI-indeling</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {classifications.map((item) => (
                  <Badge key={item} variant={item === preview.suggestedType ? "default" : "outline"}>{item}</Badge>
                ))}
              </div>
              <p className="mt-2 text-sm text-muted-foreground">
                {preview.confidence}% zekerheid, {valueLabel(preview.evidenceStrength)} bewijs. Voorgestelde actie: {preview.suggestedAction}.
              </p>
            </div>
            <Button onClick={handleAddCapture} disabled={busyId === "create" || !draft.trim()}>
              {busyId === "create" ? <Loader2 size={14} className="mr-2 animate-spin" /> : <Send size={14} className="mr-2" />}
              {busyId === "create" ? "Opslaan…" : "Toevoegen aan inbox"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Vastgelegd</p><p className="text-2xl font-semibold">{projectItems.filter((item) => item.flowState === "captured").length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Ingedeeld</p><p className="text-2xl font-semibold">{projectItems.filter((item) => item.flowState === "classified").length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Naar beoordeling gestuurd</p><p className="text-2xl font-semibold">{linkedReviewCount}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Te beoordelen</p><p className="text-2xl font-semibold">{isRealMode ? realReviews.data?.length ?? 0 : reviewItems.length}</p></CardContent></Card>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {isRealMode && realCaptures.isLoading ? <Card className="xl:col-span-2"><CardContent className="flex items-center gap-2 p-6 text-sm text-muted-foreground"><Loader2 size={16} className="animate-spin" />Vastleggingen laden...</CardContent></Card> : null}
        {isRealMode && realCaptures.error ? <Card className="border-destructive xl:col-span-2"><CardContent className="p-6 text-sm text-destructive">Vastleggingen konden niet worden geladen: {realCaptures.error.message}</CardContent></Card> : null}
        {!realCaptures.isLoading && !realCaptures.error && projectItems.length === 0 ? <Card className="xl:col-span-2"><CardContent className="p-6 text-sm text-muted-foreground">Nog geen vastleggingen. Voeg hierboven het eerste bronitem toe.</CardContent></Card> : null}
        {projectItems.map((item) => (
          <Card key={item.id}>
            <CardHeader>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <CardTitle className="text-base">{item.title}</CardTitle>
                  <CardDescription>{valueLabel(item.sourceType)} - vastgelegd {item.capturedAt}</CardDescription>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <Badge variant="outline">{item.flowState}</Badge>
                  <Badge>{item.classification}</Badge>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">{item.content}</p>
              <div className="pb-tile p-3">
                <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
                  <Brain size={14} />
                  Wat AI denkt
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-sm">
                  <div><p className="text-xs text-muted-foreground">Voorgesteld type</p><p className="font-medium">{item.aiPreview.suggestedType}</p></div>
                  <div><p className="text-xs text-muted-foreground">Zekerheid</p><p className="font-medium">{item.aiPreview.confidence}%</p></div>
                  <div><p className="text-xs text-muted-foreground">Bewijs</p><p className="font-medium">{valueLabel(item.aiPreview.evidenceStrength)}</p></div>
                  <div><p className="text-xs text-muted-foreground">Voorgestelde actie</p><p className="font-medium">{item.aiPreview.suggestedAction}</p></div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" disabled={busyId === item.id || item.flowState !== "captured"} onClick={() => action(item, "Voorbeeld van indeling", "classified", item.aiPreview.suggestedType)}>
                  {busyId === item.id ? <Loader2 size={14} className="mr-2 animate-spin" /> : null}
                  {item.flowState === "captured" ? "Voorbeeld van indeling" : "Ingedeeld"}
                </Button>
                <Button size="sm" disabled={busyId === item.id || item.flowState !== "classified"} onClick={() => action(item, "Naar Beoordelingen sturen", "sent_to_review")}>
                  {item.flowState === "sent_to_review" ? "Al in Beoordelingen" : "Naar Beoordelingen sturen"}
                </Button>
                {!isRealMode ? <Button size="sm" variant="outline" disabled={busyId === item.id || item.flowState === "sent_to_review" || item.flowState === "ignored"} onClick={() => action(item, "Ignore", "ignored")}>Negeren</Button> : null}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
};

export default CaptureCenter;
