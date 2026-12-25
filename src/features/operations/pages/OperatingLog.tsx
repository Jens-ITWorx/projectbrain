"use client";

import { valueLabel } from "@/shared/lib/valueLabels";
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
      showSuccess("Markdown van Logboek gekopieerd");
    } catch {
      showSuccess("Markdown van Logboek hieronder voorbereid");
    }
  };

  const action = async (label: string, mode?: "last 7 days" | "current state") => {
    setSummaryMode(mode);
    if (label === "Handmatig logitem toevoegen") {
      if (isRealMode && projectId) {
        await realClient.runtimePersistence.createOperatingLogEntry(projectId, {
          type: "project update",
          title: "Handmatige logboeknotitie",
          summary: "Handmatige logboeknotitie gemaakt vanuit het Logboek in live modus.",
          linkedEntityIds: [],
          source: "frontend-operating-log",
          importance: "normal",
        });
        realOperatingLog.reload();
      } else {
        addOperatingLog("Handmatige logboeknotitie", "Handmatige logboeknotitie gemaakt vanuit het Logboek.", [], "scope change");
      }
    }
    showSuccess(`${label} heeft de ${isRealMode ? "live API" : "lokale modus"} logboekstatus bijgewerkt`);
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Logboek"
        subtitle={`Chronologisch projectlogboek voor goedgekeurde wijzigingen op projectniveau. Gegevensbron: ${isRealMode ? "Live gegevens" : "Lokale modus"}.`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => realOperatingLog.reload()} disabled={!isRealMode}>Live logboek opnieuw laden</Button>
            <Button size="sm" variant="outline" onClick={exportVisibleLog}>
              <ClipboardCopy size={14} className="mr-2" />Zichtbaar logboek exporteren
            </Button>
            <Button size="sm" onClick={() => action("Handmatig logitem toevoegen")}><Plus size={14} className="mr-2" />Handmatig logitem toevoegen</Button>
          </div>
        }
      />

      <Card className="">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarClock size={18} />
            Spoor op projectniveau
          </CardTitle>
          <CardDescription>Activiteit is de dagelijkse beweging. Het bouwjournaal is de uitvoeringsgeschiedenis. Het Logboek legt goedgekeurde wijzigingen op projectniveau vast.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => action("Laatste 7 dagen samenvatten", "last 7 days")}>Laatste 7 dagen samenvatten</Button>
          <Button size="sm" onClick={() => action("Huidige toestand genereren uit logboek", "current state")}>Huidige toestand genereren uit logboek</Button>
        </CardContent>
      </Card>

      {summaryMode ? (
        <Card>
          <CardHeader>
            <CardTitle>Voorbeeld van periodesamenvatting</CardTitle>
            <CardDescription>{summaryMode === "last 7 days" ? "Samenvatting van de laatste 7 dagen" : "Huidige toestand gegenereerd uit logboek"}</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-4 text-sm">
            <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Wijzigingen in reikwijdte</p><p className="text-2xl font-semibold">{summary.scopeChanges}</p></div>
            <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Beslissingen</p><p className="text-2xl font-semibold">{summary.decisions}</p></div>
            <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Risico's</p><p>{summary.risks.length ? summary.risks.join(", ") : "Geen grote regressie in de selectie."}</p></div>
            <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Gekoppelde items</p><p>{summary.linkedEntities.join(", ") || "none"}</p></div>
          </CardContent>
        </Card>
      ) : null}

      <Tabs value={filter} onValueChange={(value) => setFilter(value as typeof filter)}>
        <TabsList className="flex h-auto flex-wrap justify-start">
          {filters.map((item) => <TabsTrigger key={item} value={item}>{valueLabel(item)}</TabsTrigger>)}
        </TabsList>
      </Tabs>

      {markdownPreview ? (
        <Card>
          <CardHeader>
            <CardTitle>Voorbeeld van markdown-export</CardTitle>
            <CardDescription>Veilig te kopiëren samenvatting van de zichtbare selectie in het Logboek.</CardDescription>
          </CardHeader>
          <CardContent>
            <pre className="pb-tile max-h-72 overflow-auto whitespace-pre-wrap p-3 text-xs text-muted-foreground">{markdownPreview}</pre>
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
                      <Badge variant="outline">{item.linkedEntityIds.length} gekoppeld</Badge>
                    </div>
                  </div>
                  <p className="text-sm text-muted-foreground">{item.summary}</p>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-sm">
                    <div className="pb-tile p-2"><span className="text-muted-foreground">Bron:</span> {item.source}</div>
                    <div className="pb-tile p-2"><span className="text-muted-foreground">Belang:</span> {item.type === "major regression" ? "critical" : "normal"}</div>
                    <div className="pb-tile p-2"><span className="text-muted-foreground">Gekoppeld item:</span> {item.linkedEntityIds[0] ?? "none"}</div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => action("Samenvatting van periode genereren", "last 7 days")}>
                      <FileText size={14} className="mr-2" />
                      Samenvatting van periode genereren
                    </Button>
                    <Button size="sm" onClick={() => action("Opnemen in Huidige toestand", "current state")}>Opnemen in Huidige toestand</Button>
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
