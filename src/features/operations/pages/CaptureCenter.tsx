"use client";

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
      showError("Capture needs input first");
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
        showSuccess("Capture saved through the live API");
      } catch (error) {
        showError(error instanceof Error ? error.message : "Capture could not be saved.");
      } finally {
        setBusyId(undefined);
      }
      return;
    }

    addCapture({ type: captureType, content: draft });
    setDraft("");
    showSuccess("Capture added to persistent local runtime inbox");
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
        showSuccess(`${label} saved through the live API`);
      } catch (error) {
        showError(error instanceof Error ? error.message : `${label} could not be saved.`);
      } finally {
        setBusyId(undefined);
      }
      return;
    }

    if (flowState === "classified") classifyCapture(item.id, classification);
    if (flowState === "ignored") ignoreCapture(item.id);
    if (flowState === "sent_to_review") sendCaptureToReview(item.id, classification);
    showSuccess(`${label} updated the shared local runtime state`);
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Capture Center"
        subtitle="Central inbox for raw notes, AI output, build summaries, errors and documentation snippets."
      />

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
          <div>
            <p className="font-semibold">Capture data source</p>
            <p className="text-muted-foreground">{isRealMode ? "Live data mode creates, classifies and sends captures through the backend." : "Local runtime mode: captures stay in browser storage."}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={isRealMode ? "default" : "outline"}>{isRealMode ? "Live data" : "Local runtime"}</Badge>
            <Button size="sm" variant="outline" asChild><Link to={`/projects/${projectId}/source-library`}><Library size={14} className="mr-2" /> Source Library</Link></Button>
            {isRealMode ? <Button size="sm" variant="outline" onClick={() => realCaptures.reload()}>Reload</Button> : null}
          </div>
        </CardContent>
      </Card>

      <Card className="border-l-4 border-l-primary">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Inbox size={18} />
            Capture anything
          </CardTitle>
          <CardDescription>Captured input is classified first, then sent to Review Queue before it can become truth.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-sm">
            {["Raw input", "AI classification preview", "Review candidate"].map((step, index) => (
              <div key={step} className="rounded-md border bg-muted/30 p-3">
                <p className="text-xs font-semibold uppercase text-muted-foreground">Step {index + 1}</p>
                <p>{step}</p>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-3">
            <Label className="sr-only" htmlFor="capture-type">Capture type</Label>
            <select
              id="capture-type"
              value={captureType}
              onChange={(event) => setCaptureType(event.target.value)}
              className="h-10 rounded-md border bg-background px-3 text-sm"
              aria-label="Capture type"
            >
              {captureTypes.map((type) => <option key={type}>{type}</option>)}
            </select>
            <div>
              <Label className="sr-only" htmlFor="capture-content">Capture content</Label>
              <Textarea
                id="capture-content"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Paste a note, build summary, Codex output, error log, docs snippet..."
                className="min-h-28"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
            <div>
              <p className="text-xs uppercase text-muted-foreground">AI classification preview</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {classifications.map((item) => (
                  <Badge key={item} variant={item === preview.suggestedType ? "default" : "outline"}>{item}</Badge>
                ))}
              </div>
              <p className="mt-2 text-sm text-muted-foreground">
                {preview.confidence}% confidence, {preview.evidenceStrength} evidence. Suggested action: {preview.suggestedAction}.
              </p>
            </div>
            <Button onClick={handleAddCapture} disabled={busyId === "create" || !draft.trim()}>
              {busyId === "create" ? <Loader2 size={14} className="mr-2 animate-spin" /> : <Send size={14} className="mr-2" />}
              {busyId === "create" ? "Saving..." : "Add to capture inbox"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Captured</p><p className="text-2xl font-semibold">{projectItems.filter((item) => item.flowState === "captured").length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Classified</p><p className="text-2xl font-semibold">{projectItems.filter((item) => item.flowState === "classified").length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Sent to Review</p><p className="text-2xl font-semibold">{linkedReviewCount}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Review Queue</p><p className="text-2xl font-semibold">{isRealMode ? realReviews.data?.length ?? 0 : reviewItems.length}</p></CardContent></Card>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {isRealMode && realCaptures.isLoading ? <Card className="xl:col-span-2"><CardContent className="flex items-center gap-2 p-6 text-sm text-muted-foreground"><Loader2 size={16} className="animate-spin" />Captures loading...</CardContent></Card> : null}
        {isRealMode && realCaptures.error ? <Card className="border-destructive xl:col-span-2"><CardContent className="p-6 text-sm text-destructive">Captures could not be loaded: {realCaptures.error.message}</CardContent></Card> : null}
        {!realCaptures.isLoading && !realCaptures.error && projectItems.length === 0 ? <Card className="xl:col-span-2"><CardContent className="p-6 text-sm text-muted-foreground">No captures yet. Add the first source item above.</CardContent></Card> : null}
        {projectItems.map((item) => (
          <Card key={item.id}>
            <CardHeader>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <CardTitle className="text-base">{item.title}</CardTitle>
                  <CardDescription>{item.sourceType} - captured {item.capturedAt}</CardDescription>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <Badge variant="outline">{item.flowState}</Badge>
                  <Badge>{item.classification}</Badge>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">{item.content}</p>
              <div className="rounded-md border bg-muted/20 p-3">
                <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
                  <Brain size={14} />
                  What AI thinks
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-sm">
                  <div><p className="text-xs text-muted-foreground">Suggested type</p><p className="font-medium">{item.aiPreview.suggestedType}</p></div>
                  <div><p className="text-xs text-muted-foreground">Confidence</p><p className="font-medium">{item.aiPreview.confidence}%</p></div>
                  <div><p className="text-xs text-muted-foreground">Evidence</p><p className="font-medium">{item.aiPreview.evidenceStrength}</p></div>
                  <div><p className="text-xs text-muted-foreground">Suggested action</p><p className="font-medium">{item.aiPreview.suggestedAction}</p></div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" disabled={busyId === item.id || item.flowState !== "captured"} onClick={() => action(item, "Classify preview", "classified", item.aiPreview.suggestedType)}>
                  {busyId === item.id ? <Loader2 size={14} className="mr-2 animate-spin" /> : null}
                  {item.flowState === "captured" ? "Classify preview" : "Classified"}
                </Button>
                <Button size="sm" disabled={busyId === item.id || item.flowState !== "classified"} onClick={() => action(item, "Send to Review Queue", "sent_to_review")}>
                  {item.flowState === "sent_to_review" ? "Already in Review Queue" : "Send to Review Queue"}
                </Button>
                {!isRealMode ? <Button size="sm" variant="outline" disabled={busyId === item.id || item.flowState === "sent_to_review" || item.flowState === "ignored"} onClick={() => action(item, "Ignore", "ignored")}>Ignore</Button> : null}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
};

export default CaptureCenter;
