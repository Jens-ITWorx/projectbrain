"use client";

import { useState } from "react";
import { FileText, PackageCheck, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui";
import type { CurrentStateReport } from "@/shared/lib/model";
import { showSuccess } from "@/utils/toast";
import { useOperationRuntime } from "../lib/operationRuntime";

type CurrentStatePanelProps = {
  report?: CurrentStateReport;
};

const lineList = (title: string, items: string[] = []) => (
  <div className="pb-tile p-3">
    <p className="text-xs font-semibold text-muted-foreground">{title}</p>
    <div className="mt-2 space-y-1">
      {items.length ? items.map((item) => (
        <p key={item} className="text-sm">- {item}</p>
      )) : <p className="text-sm text-muted-foreground">Geen items.</p>}
    </div>
  </div>
);

const CurrentStatePanel = ({ report }: CurrentStatePanelProps) => {
  const [regeneratedAt, setRegeneratedAt] = useState<string | undefined>();
  const [showMarkdown, setShowMarkdown] = useState(false);
  const [included, setIncluded] = useState(false);

  const generatedAt = regeneratedAt ?? report?.generatedAt ?? "niet gegenereerd";
  const { captureItems, reviewItems, aiActionRuns, operatingLog, truthItems, handoffBundles, todoItems, projectUpdates, addReviewItem, addOperatingLog } = useOperationRuntime(report?.projectId);
  const unresolvedReviewItems = reviewItems.filter((item) => !item.reviewStatus || item.reviewStatus === "pending");

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <CardTitle className="flex items-center gap-2">
            <PackageCheck size={18} />
            Rapport Huidige toestand
          </CardTitle>
          <div className="flex flex-wrap gap-2">
            <Badge variant="outline">{generatedAt}</Badge>
            <Badge variant={included ? "default" : "secondary"}>{included ? "opgenomen in contextpakket" : "niet opgenomen"}</Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="pb-tile p-3 text-sm">
          <p className="font-medium">Actief contextpakket</p>
          <p className="text-muted-foreground">{report?.activeContextPackId ?? "Geen actief contextpakket gekoppeld."}</p>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8 text-sm">
          <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Vastleggingen</p><p className="text-2xl font-semibold">{captureItems.length}</p></div>
          <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Openstaande beoordelingen</p><p className="text-2xl font-semibold">{unresolvedReviewItems.length}</p></div>
          <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">AI-uitvoeringen</p><p className="text-2xl font-semibold">{aiActionRuns.length}</p></div>
          <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Vastgestelde projectkennis</p><p className="text-2xl font-semibold">{truthItems.length}</p></div>
          <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Overdrachten</p><p className="text-2xl font-semibold">{handoffBundles.length}</p></div>
          <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Projectupdates</p><p className="text-2xl font-semibold">{projectUpdates.length}</p></div>
          <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Open taken</p><p className="text-2xl font-semibold">{todoItems.filter((item) => item.status !== "done").length}</p></div>
          <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Logboek</p><p className="text-2xl font-semibold">{operatingLog.length}</p></div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {lineList("Wat er is", report?.exists)}
          {lineList("Wat werkt", report?.works)}
          {lineList("Wat onzeker is", report?.uncertain)}
          {lineList("Wat kapot is", report?.broken)}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-3">
          {lineList("Huidige risico's", report?.currentRisks)}
          {lineList("Openstaande beoordelingsitems", report?.pendingReviewItemIds)}
          {lineList("Lokale vastgestelde projectkennis", truthItems.slice(0, 8).map((item) => `${item.kind}: ${item.title}`))}
          {lineList("Systeemoverdrachten", handoffBundles.slice(0, 8).map((item) => `${item.target}: ${item.title} (${item.qualityScore}% kwaliteit)`))}
          {lineList("Projectupdates", projectUpdates.slice(0, 8).map((item) => `${item.status}: ${item.targetArea} / ${item.title}`))}
          {lineList("Open taken", todoItems.filter((item) => item.status !== "done").slice(0, 8).map((item) => `${item.priority}: ${item.title}`))}
          {lineList("Aanbevolen vervolgacties", report?.recommendedNextActions)}
        </div>
        {showMarkdown ? (
          <div className="pb-tile p-3 text-sm">
            <p className="font-medium">Voorbeeld van markdown-export</p>
            <pre className="mt-2 whitespace-pre-wrap text-xs text-muted-foreground">{`# Current State

Generated: ${generatedAt}
Context Pack: ${report?.activeContextPackId ?? "none"}

## What works
${(report?.works ?? []).map((item) => `- ${item}`).join("\n")}

## Local accepted truth
${truthItems.map((item) => `- [${item.kind}] ${item.title}`).join("\n") || "- None"}

## Runtime handoffs
${handoffBundles.map((item) => `- [${item.target}] ${item.title} (${item.qualityScore}% quality)`).join("\n") || "- None"}

## Project updates
${projectUpdates.map((item) => `- [${item.status}] [${item.targetArea}] ${item.title}`).join("\n") || "- None"}

## Open todos
${todoItems.filter((item) => item.status !== "done").map((item) => `- [${item.priority}] ${item.title}`).join("\n") || "- None"}`}</pre>
          </div>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            onClick={() => {
              const timestamp = new Date().toLocaleString();
              setRegeneratedAt(timestamp);
              const reviewItem = addReviewItem({
                type: "documentation update",
                title: "Beoordeel opnieuw gegenereerd rapport Huidige toestand",
                description: "Een opnieuw gegenereerd rapport Huidige toestand moet worden beoordeeld voordat het goedgekeurde projectdocumentatie wordt.",
                source: "current-state-report",
                priority: "important",
                confidence: 82,
                evidenceStrength: "medium",
                suggestedAction: "Beoordeel het opnieuw gegenereerde rapport en neem goedgekeurde delen op in het actieve contextpakket.",
              });
              addOperatingLog(
                "Huidige toestand opnieuw gegenereerd",
                `Rapport Huidige toestand opnieuw gegenereerd op ${timestamp} en klaargezet voor beoordeling.`,
                reviewItem ? [reviewItem.id] : [],
                "accepted AI suggestion",
              );
              showSuccess("Voorbeeld van huidige toestand opnieuw gegenereerd en klaargezet voor Beoordelingen");
            }}
          >
            <RefreshCw size={14} className="mr-2" />
            Voorbeeld opnieuw genereren
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setShowMarkdown((value) => !value);
              showSuccess("Voorbeeld van markdown-export voorbereid");
            }}
          >
            <FileText size={14} className="mr-2" />
            Markdown-voorbeeld exporteren
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setIncluded(true);
              addOperatingLog(
                "Huidige toestand opgenomen in contextpakket",
                "Opname van het rapport Huidige toestand in het actieve contextpakket is als voorbeeld getoond.",
                report?.id ? [report.id] : [],
                "accepted AI suggestion",
              );
              showSuccess("Voorbeeld van rapportopname toegevoegd aan actief contextpakket");
            }}
          >
            Voorbeeld van opname in contextpakket
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};

export default CurrentStatePanel;
