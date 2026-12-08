"use client";

import { useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { CalendarClock, ClipboardCopy, FileText, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/ui/PageHeader";
import { useOperationRuntime } from "../lib/operationRuntime";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { realClient } from "@/shared/api/realClient";
import { useProjectOperatingLogData } from "@/shared/hooks/useProjectData";
import { showSuccess } from "@/utils/toast";

const filters = ["all", "scope change", "decision", "import", "codex run", "accepted AI suggestion", "major regression", "release", "accepted truth", "project update"] as const;

const OperatingLog = () => {
  const { projectId } = useParams();
  const [filter, setFilter] = useState<(typeof filters)[number]>("all");
  const [summaryMode, setSummaryMode] = useState<"last 7 days" | "current state" | undefined>();
  const [markdownPreview, setMarkdownPreview] = useState<string | undefined>();
  const isRealMode = projectBrainClientMode === "real";
  const realOperatingLog = useProjectOperatingLogData(projectId);
  const { operatingLog, addOperatingLog } = useOperationRuntime(projectId);

  const sourceLog = useMemo(
    () => (isRealMode ? realOperatingLog.data ?? [] : operatingLog),
    [isRealMode, operatingLog, realOperatingLog.data],
  );

  const items = useMemo(() => {
    const projectItems = sourceLog.filter((item) => item.projectId === projectId);
    return filter === "all" ? projectItems : projectItems.filter((item) => item.type === filter);
  }, [filter, sourceLog, projectId]);

  const summary = useMemo(() => {
    const sourceItems = items.slice(0, 4);
    return {
      scopeChanges: sourceItems.filter((item) => item.type === "scope change").length,
      decisions: sourceItems.filter((item) => item.type === "decision").length,
      risks: sourceItems.filter((item) => item.type === "major regression").map((item) => item.title),
      linkedEntities: Array.from(new Set(sourceItems.flatMap((item) => item.linkedEntityIds))).slice(0, 5),
    };
  }, [items]);


  const exportVisibleLog = async () => {
    const markdown = [
      `# ProjectBrain Operating Log`,
      ``,
      `Project: ${projectId ?? "unknown"}`,
      `Filter: ${filter}`,
      `Generated: ${new Date().toISOString()}`,
      ``,
      ...items.map((item) => `- ${item.timestamp} — ${item.title} (${item.type})\n  ${item.summary}\n  Linked: ${item.linkedEntityIds.join(", ") || "none"}`),
    ].join("\n");
    setMarkdownPreview(markdown);
    try {
      await navigator.clipboard?.writeText(markdown);
      showSuccess("Operating Log markdown copied");
    } catch {
      showSuccess("Operating Log markdown prepared below");
    }
  };

  const action = async (label: string, mode?: "last 7 days" | "current state") => {
    setSummaryMode(mode);
    if (label === "Add manual log entry") {
      if (isRealMode && projectId) {
        await realClient.runtimePersistence.createOperatingLogEntry(projectId, {
          type: "project update",
          title: "Manual operating note",
          summary: "Manual operating note created from the real-mode Operating Log UI.",
          linkedEntityIds: [],
          source: "frontend-operating-log",
          importance: "normal",
        });
        realOperatingLog.reload();
      } else {
        addOperatingLog("Manual operating note", "Manual operating note created from the Operating Log UI.", [], "scope change");
      }
    }
    showSuccess(`${label} updated the ${isRealMode ? "real API" : "local runtime"} operating state`);
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Operating Log"
        subtitle={`Chronological project log for accepted project-level changes. Data source: ${isRealMode ? "Live data" : "Local runtime"}.`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => realOperatingLog.reload()} disabled={!isRealMode}>Reload real log</Button>
            <Button size="sm" variant="outline" onClick={exportVisibleLog}>
              <ClipboardCopy size={14} className="mr-2" />Export visible log
            </Button>
            <Button size="sm" onClick={() => action("Add manual log entry")}><Plus size={14} className="mr-2" />Add manual log entry</Button>
          </div>
        }
      />

      <Card className="border-l-4 border-l-primary">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarClock size={18} />
            Project-level trace
          </CardTitle>
          <CardDescription>Activity is day-to-day movement. Build Journal is implementation history. Operating Log records accepted project-level change.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => action("Summarize last 7 days", "last 7 days")}>Summarize last 7 days</Button>
          <Button size="sm" onClick={() => action("Generate current state from log", "current state")}>Generate current state from log</Button>
        </CardContent>
      </Card>

      {summaryMode ? (
        <Card>
          <CardHeader>
            <CardTitle>Period summary preview</CardTitle>
            <CardDescription>{summaryMode === "last 7 days" ? "Last 7 days summary" : "Current state generated from operating log"}</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-4 text-sm">
            <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Scope changes</p><p className="text-2xl font-semibold">{summary.scopeChanges}</p></div>
            <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Decisions</p><p className="text-2xl font-semibold">{summary.decisions}</p></div>
            <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Risks</p><p>{summary.risks.length ? summary.risks.join(", ") : "No major regression in selection."}</p></div>
            <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Linked entities</p><p>{summary.linkedEntities.join(", ") || "none"}</p></div>
          </CardContent>
        </Card>
      ) : null}

      <Tabs value={filter} onValueChange={(value) => setFilter(value as typeof filter)}>
        <TabsList className="flex h-auto flex-wrap justify-start">
          {filters.map((item) => <TabsTrigger key={item} value={item}>{item}</TabsTrigger>)}
        </TabsList>
      </Tabs>

      {markdownPreview ? (
        <Card>
          <CardHeader>
            <CardTitle>Markdown export preview</CardTitle>
            <CardDescription>Copy-safe summary of the currently visible Operating Log selection.</CardDescription>
          </CardHeader>
          <CardContent>
            <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-md border bg-muted/30 p-3 text-xs text-muted-foreground">{markdownPreview}</pre>
          </CardContent>
        </Card>
      ) : null}

      <div className="space-y-4">
        {items.map((item, index) => (
          <Card key={item.id}>
            <CardContent className="p-5">
              <div className="grid grid-cols-[32px_1fr] gap-4">
                <div className="flex flex-col items-center">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary">{index + 1}</div>
                  <div className="mt-2 h-full min-h-12 w-px bg-border" />
                </div>
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm text-muted-foreground">{new Date(item.timestamp).toLocaleString()}</p>
                      <h3 className="text-base font-semibold">{item.title}</h3>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Badge>{item.type}</Badge>
                      <Badge variant="outline">{item.linkedEntityIds.length} linked</Badge>
                    </div>
                  </div>
                  <p className="text-sm text-muted-foreground">{item.summary}</p>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-sm">
                    <div className="rounded-md border p-2"><span className="text-muted-foreground">Source:</span> {item.source}</div>
                    <div className="rounded-md border p-2"><span className="text-muted-foreground">Importance:</span> {item.type === "major regression" ? "critical" : "normal"}</div>
                    <div className="rounded-md border p-2"><span className="text-muted-foreground">Linked entity:</span> {item.linkedEntityIds[0] ?? "none"}</div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => action("Generate summary from period", "last 7 days")}>
                      <FileText size={14} className="mr-2" />
                      Generate summary from period
                    </Button>
                    <Button size="sm" onClick={() => action("Include in Current State", "current state")}>Include in Current State</Button>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
};

export default OperatingLog;
