"use client";

import { valueLabel } from "@/shared/lib/valueLabels";
import { ClipboardCopy, PackagePlus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { showSuccess } from "@/utils/toast";
import { useOperationRuntime } from "../lib/operationRuntime";

type RuntimeTruthLedgerProps = {
  projectId?: string;
  compact?: boolean;
};

const buildTruthMarkdown = (items: ReturnType<typeof useOperationRuntime>["truthItems"]) => [
  "# ProjectBrain Local Accepted Truth",
  "",
  `Generated: ${new Date().toISOString()}`,
  "",
  ...(
    items.length
      ? items.map((item) => [
          `## ${item.title}`,
          `- Kind: ${item.kind}`,
          `- Status: ${item.status}`,
          `- Source: ${item.source}`,
          `- Confidence: ${item.confidence}%`,
          `- Evidence strength: ${item.evidenceStrength}`,
          `- Created: ${item.createdAt}`,
          "",
          item.summary,
          "",
        ].join("\n"))
      : ["Er is nog geen vastgestelde projectkennis aangemaakt."]
  ),
].join("\n");

const RuntimeTruthLedger = ({ projectId, compact = false }: RuntimeTruthLedgerProps) => {
  const { truthItems, createHandoffBundle } = useOperationRuntime(projectId);
  const items = compact ? truthItems.slice(0, 5) : truthItems;
  const byKind = truthItems.reduce<Record<string, number>>((acc, item) => {
    acc[item.kind] = (acc[item.kind] ?? 0) + 1;
    return acc;
  }, {});

  const copyTruthMarkdown = async () => {
    const markdown = buildTruthMarkdown(truthItems);
    try {
      await navigator.clipboard?.writeText(markdown);
      showSuccess("Markdown van vastgestelde projectkennis gekopieerd");
    } catch {
      showSuccess("Markdown van vastgestelde projectkennis voorbereid; klembord niet beschikbaar in deze browser");
    }
  };

  const createBundle = (target: "context-pack" | "codex-task") => {
    const bundle = createHandoffBundle(target, target === "codex-task" ? "Codex-taakoverdracht voor vastgestelde projectkennis" : "Contextoverdracht voor vastgestelde projectkennis");
    showSuccess(bundle ? `${target} overdracht aangemaakt vanuit vastgestelde projectkennis` : "Geen project-runtime beschikbaar voor overdracht");
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>Lokaal vastgestelde projectkennis</CardTitle>
            <CardDescription>
              Beoordelingsbeslissingen die zijn goedgekeurd, omgezet of samengevoegd in het lokale werkmodel.
            </CardDescription>
          </div>
          <Badge variant="outline">{truthItems.length} {truthItems.length === 1 ? "item" : "items"}</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={copyTruthMarkdown} disabled={!truthItems.length}>
            <ClipboardCopy size={14} className="mr-2" />
            Markdown van projectkennis exporteren
          </Button>
          <Button size="sm" variant="outline" onClick={() => createBundle("context-pack")} disabled={!truthItems.length}>
            <PackagePlus size={14} className="mr-2" />
            Contextoverdracht maken
          </Button>
          <Button size="sm" variant="outline" onClick={() => createBundle("codex-task")} disabled={!truthItems.length}>
            Codex-overdracht maken
          </Button>
        </div>

        {truthItems.length ? (
          <>
            <div className="flex flex-wrap gap-2">
              {Object.entries(byKind).map(([kind, count]) => (
                <Badge key={kind} variant="secondary">{kind}: {count}</Badge>
              ))}
            </div>
            <div className="space-y-3">
              {items.map((item) => (
                <div key={item.id} className="pb-tile p-3 text-sm">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="font-semibold">{item.title}</p>
                    <div className="flex flex-wrap gap-1">
                      <Badge>{item.kind}</Badge>
                      <Badge variant="outline">{item.status}</Badge>
                    </div>
                  </div>
                  <p className="mt-1 text-muted-foreground">{item.summary}</p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Bron: {item.source} · Bewijs: {valueLabel(item.evidenceStrength)} · Zekerheid: {item.confidence}%
                  </p>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
            Nog geen lokale updates van projectkennis. Keur items in Beoordelingen goed, voeg ze samen of zet ze om om dit overzicht te vullen.
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default RuntimeTruthLedger;
