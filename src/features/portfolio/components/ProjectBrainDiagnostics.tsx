"use client";

import { valueLabel } from "@/shared/lib/valueLabels";
import { getUserFacingError } from "@/shared/lib/userFacingError";
import { useCallback, useEffect, useState } from "react";
import { Activity, CheckCircle2, CircleAlert, Loader2, RefreshCw, Wrench } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { realClient, type DiagnosticHistoryEntry, type DiagnosticReport } from "@/shared/api/realClient";

const statusVariant = (status: DiagnosticReport["status"]) => status === "healthy" ? "secondary" : status === "degraded" ? "outline" : "destructive";
const checkIcon = (status: DiagnosticReport["checks"][number]["status"]) => status === "pass" ? <CheckCircle2 size={15} className="text-info" /> : status === "warn" ? <CircleAlert size={15} className="text-warning" /> : <CircleAlert size={15} className="text-destructive" />;

export const ProjectBrainDiagnostics = () => {
  const [report, setReport] = useState<DiagnosticReport>();
  const [history, setHistory] = useState<DiagnosticHistoryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();

  const loadHistory = useCallback(async () => {
    try { setHistory((await realClient.operatingSystem.getDiagnosticHistory()).data.items); } catch { setHistory([]); }
  }, []);

  useEffect(() => { if (projectBrainClientMode === "real") void loadHistory(); }, [loadHistory]);

  const run = async () => {
    setLoading(true);
    setError(undefined);
    try { setReport((await realClient.operatingSystem.runDiagnostics()).data); await loadHistory(); }
    catch (cause) { setError(getUserFacingError(cause, "Diagnose kon niet worden uitgevoerd.")); }
    finally { setLoading(false); }
  };

  if (projectBrainClientMode !== "real") return null;

  return <Card id="portfolio-diagnostics" className="scroll-mt-24">
    <CardHeader className="pb-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><CardTitle className="flex items-center gap-2"><Activity size={18} />ProjectBrain-diagnose</CardTitle><CardDescription>Controleer of opslag, workers, leases, connectoren en analyse werkelijk kunnen doorwerken.</CardDescription></div>
        <Button variant="outline" size="sm" onClick={() => void run()} disabled={loading}>{loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}{loading ? "Controleren…" : "Diagnose uitvoeren"}</Button>
      </div>
    </CardHeader>
    <CardContent className="space-y-4">
      {!report && !error ? <p className="text-sm text-muted-foreground">Nog niet gecontroleerd. Start een veilige diagnose; gewone reads en lease-reclaim worden gebruikt, geen destructieve write-probe.</p> : null}
      {error ? <p className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive" role="alert">{error}</p> : null}
      {report ? <>
        <div className="flex flex-wrap items-center gap-2"><Badge variant={statusVariant(report.status)}>{report.status === "healthy" ? "Gezond" : report.status === "degraded" ? "Aandacht nodig" : "Niet beschikbaar"}</Badge><span className="text-sm text-muted-foreground">{report.summary}</span></div>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {report.checks.map((check) => <div key={check.id} className="pb-tile p-3"><div className="flex items-center gap-2 text-sm font-medium">{checkIcon(check.status)}{check.label}</div><p className="mt-1 text-xs leading-5 text-muted-foreground">{check.summary}</p>{check.repairAction ? <p className="mt-2 flex items-start gap-1 text-xs text-warning"><Wrench size={12} className="mt-0.5 shrink-0" />{check.repairAction}</p> : null}</div>)}
        </div>
        {report.stuck.length ? <div className="rounded-md border border-warning/30 bg-warning/10 p-3"><p className="text-sm font-semibold">Automatisch herstelde of te herstellen situaties</p><ul className="mt-2 space-y-1 text-xs text-warning">{report.stuck.map((item) => <li key={`${item.kind}:${item.referenceId ?? item.summary}`}>{item.summary}</li>)}</ul></div> : null}
        <details className="rounded-md border bg-muted/20"><summary className="cursor-pointer p-3 text-sm font-medium">Technische details</summary><div className="grid gap-3 border-t p-3 text-xs md:grid-cols-2"><div><p className="font-semibold">Connectorstatus: {valueLabel(report.connectorHealth.status)}</p>{Object.entries(report.connectorHealth.dimensions).map(([key, dimension]) => <p key={key} className="mt-1 text-muted-foreground">{key}: {valueLabel(dimension.status)} · {dimension.summary}</p>)}</div><div><p className="font-semibold">Interne SLO-signalen</p>{report.slo.map((item) => <p key={item.id} className="mt-1 text-muted-foreground">{item.id}: {item.observed} / {item.target} · {valueLabel(item.status)}</p>)}</div></div></details>
        {history.length ? <details className="rounded-md border"><summary className="cursor-pointer p-3 text-sm font-medium">Vorige diagnoses</summary><div className="space-y-1 border-t p-3">{history.slice(0, 5).map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 text-xs"><span>{new Date(item.generatedAt).toLocaleString("nl-BE")} · {item.summary}</span><Badge variant={statusVariant(item.status)}>{item.status}</Badge></div>)}</div></details> : null}
      </> : null}
    </CardContent>
  </Card>;
};
