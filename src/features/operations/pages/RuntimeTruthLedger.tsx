"use client";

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
      : ["No accepted truth has been created yet."]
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
      showSuccess("Accepted truth markdown copied");
    } catch {
      showSuccess("Accepted truth markdown prepared; clipboard unavailable in this browser context");
    }
  };

  const createBundle = (target: "context-pack" | "codex-task") => {
    const bundle = createHandoffBundle(target, target === "codex-task" ? "Accepted truth Codex task handoff" : "Accepted truth context handoff");
    showSuccess(bundle ? `${target} handoff created from accepted truth` : "No project runtime available for handoff");
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>Local Accepted Truth</CardTitle>
            <CardDescription>
              Review decisions that have been accepted, converted or merged into the local operating model.
            </CardDescription>
          </div>
          <Badge variant="outline">{truthItems.length} item(s)</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={copyTruthMarkdown} disabled={!truthItems.length}>
            <ClipboardCopy size={14} className="mr-2" />
            Export truth markdown
          </Button>
          <Button size="sm" variant="outline" onClick={() => createBundle("context-pack")} disabled={!truthItems.length}>
            <PackagePlus size={14} className="mr-2" />
            Create context handoff
          </Button>
          <Button size="sm" variant="outline" onClick={() => createBundle("codex-task")} disabled={!truthItems.length}>
            Create Codex handoff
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
                <div key={item.id} className="rounded-md border p-3 text-sm">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="font-semibold">{item.title}</p>
                    <div className="flex flex-wrap gap-1">
                      <Badge>{item.kind}</Badge>
                      <Badge variant="outline">{item.status}</Badge>
                    </div>
                  </div>
                  <p className="mt-1 text-muted-foreground">{item.summary}</p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Source: {item.source} · Evidence: {item.evidenceStrength} · Confidence: {item.confidence}%
                  </p>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
            No local truth updates yet. Accept, merge or convert Review Queue items to populate this ledger.
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default RuntimeTruthLedger;
