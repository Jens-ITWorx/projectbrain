import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Ban, CheckCircle2, Loader2, Play, RefreshCw, ServerCog } from "lucide-react";
import { useParams } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/PageHeader";
import { Progress } from "@/components/ui/progress";
import { httpClient } from "@/shared/api/httpClient";
import { showError, showSuccess } from "@/utils/toast";

type AnalysisJob = {
  id: string;
  status: "queued" | "running" | "succeeded" | "failed" | "cancelled";
  progressCurrent: number;
  progressTotal: number;
  summaryText?: string;
  summaryJson?: { repositoryCount?: number; succeeded?: number; failed?: number; findingCount?: number };
  errorCode?: string;
  createdAt: string;
};
type AnalysisResult = { repository: string; status: string; summary?: string; findingCount: number; errorCode?: string; detail?: { findings?: Array<{ severity: string; code: string; message: string }> } };
type ResultsPage = { items: AnalysisResult[]; nextCursor?: string };

const activeStatuses = new Set(["queued", "running"]);
const statusLabel: Record<AnalysisJob["status"], string> = { queued: "Wachtrij", running: "Bezig", succeeded: "Voltooid", failed: "Mislukt", cancelled: "Geannuleerd" };

const RepositoryAnalysisJobs = () => {
  const { projectId = "" } = useParams();
  const [jobs, setJobs] = useState<AnalysisJob[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string>();
  const [results, setResults] = useState<AnalysisResult[]>([]);
  const [nextCursor, setNextCursor] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);

  const refresh = useCallback(async () => {
    if (!projectId) return;
    try {
      const response = await httpClient.get<{ items: AnalysisJob[] }>(`/api/projects/${projectId}/analysis-jobs?limit=20`);
      setJobs(response.data.items);
      setSelectedJobId((current) => current ?? response.data.items[0]?.id);
    } catch (error) {
      showError(error instanceof Error ? error.message : "Analysejobs konden niet worden geladen.");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => { void refresh(); }, [refresh]);
  const hasActiveJobs = jobs.some((job) => activeStatuses.has(job.status));
  useEffect(() => {
    if (!hasActiveJobs) return;
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void refresh(); }, 5_000);
    return () => window.clearInterval(timer);
  }, [hasActiveJobs, refresh]);

  const selected = useMemo(() => jobs.find((job) => job.id === selectedJobId), [jobs, selectedJobId]);

  const start = async () => {
    setStarting(true);
    try {
      const response = await httpClient.post<{ job: AnalysisJob; deduplicated: boolean }>(`/api/projects/${projectId}/analysis-jobs`, { includeBranches: true, includePullRequests: true, includeActions: true });
      setSelectedJobId(response.data.job.id);
      setResults([]);
      setNextCursor(undefined);
      await refresh();
      showSuccess(response.data.deduplicated ? "Dezelfde analysejob was al actief." : "Repositoryanalyse staat veilig in de serverwachtrij.");
    } catch (error) {
      showError(error instanceof Error ? error.message : "Analyse kon niet worden gestart.");
    } finally {
      setStarting(false);
    }
  };

  const loadResults = async (cursor?: string, append = false) => {
    if (!selectedJobId) return;
    try {
      const query = new URLSearchParams({ pageSize: "5", characterBudget: "16000", ...(cursor ? { cursor } : {}) });
      const response = await httpClient.get<ResultsPage>(`/api/projects/${projectId}/analysis-jobs/${selectedJobId}/results?${query}`);
      setResults((current) => append ? [...current, ...response.data.items] : response.data.items);
      setNextCursor(response.data.nextCursor);
    } catch (error) {
      showError(error instanceof Error ? error.message : "Resultaten konden niet worden geladen.");
    }
  };

  const cancel = async () => {
    if (!selectedJobId) return;
    try {
      await httpClient.post(`/api/projects/${projectId}/analysis-jobs/${selectedJobId}/cancel`, {});
      await refresh();
      showSuccess("Annulering is naar de worker gestuurd.");
    } catch (error) {
      showError(error instanceof Error ? error.message : "Analyse kon niet worden geannuleerd.");
    }
  };

  const progress = selected?.progressTotal ? Math.round(selected.progressCurrent / selected.progressTotal * 100) : 0;

  return (
    <div className="space-y-6">
      <PageHeader title="Server-side repositoryanalyse" subtitle="Laat ProjectBrain Gitea in een begrensde achtergrondjob analyseren. ChatGPT ontvangt alleen compacte status- en resultaatpagina’s." />
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void start()} disabled={starting || !projectId}><Play size={16} className="mr-2" />{starting ? "Starten…" : "Nieuwe portfolioanalyse"}</Button>
        <Button variant="outline" onClick={() => void refresh()}><RefreshCw size={16} className="mr-2" />Vernieuwen</Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(260px,0.8fr)_minmax(0,1.6fr)]">
        <Card>
          <CardHeader><CardTitle className="text-base">Analysejobs</CardTitle><CardDescription>Maximaal één job tegelijk; identieke actieve verzoeken worden samengevoegd.</CardDescription></CardHeader>
          <CardContent className="space-y-2">
            {loading ? <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="animate-spin" size={16} />Laden…</div> : null}
            {!loading && !jobs.length ? <p className="text-sm text-muted-foreground">Nog geen analyses voor dit project.</p> : null}
            {jobs.map((job) => <button key={job.id} type="button" onClick={() => { setSelectedJobId(job.id); setResults([]); setNextCursor(undefined); }} className={`w-full rounded-lg border p-3 text-left transition-colors ${selectedJobId === job.id ? "border-primary bg-primary/5" : "hover:bg-muted/50"}`}>
              <div className="flex items-center justify-between gap-2"><span className="font-mono text-xs">{job.id.slice(0, 12)}</span><Badge variant={job.status === "failed" ? "destructive" : "secondary"}>{statusLabel[job.status]}</Badge></div>
              <p className="mt-2 text-xs text-muted-foreground">{job.progressCurrent}/{job.progressTotal} repositories · {new Date(job.createdAt).toLocaleString()}</p>
            </button>)}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2 text-base"><ServerCog size={18} />Jobstatus</CardTitle><CardDescription>{selected?.summaryText ?? "Selecteer of start een analysejob."}</CardDescription></CardHeader>
          <CardContent className="space-y-4">
            {selected ? <>
              <Progress value={progress} />
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg bg-muted p-3"><strong>{progress}%</strong><p className="text-xs text-muted-foreground">Voortgang</p></div>
                <div className="rounded-lg bg-muted p-3"><strong>{selected.summaryJson?.succeeded ?? 0}</strong><p className="text-xs text-muted-foreground">Geslaagd</p></div>
                <div className="rounded-lg bg-muted p-3"><strong>{selected.summaryJson?.findingCount ?? 0}</strong><p className="text-xs text-muted-foreground">Bevindingen</p></div>
                <div className="rounded-lg bg-muted p-3"><strong>{selected.summaryJson?.failed ?? 0}</strong><p className="text-xs text-muted-foreground">Mislukt</p></div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => void loadResults()}>Eerste 5 resultaten</Button>
                {activeStatuses.has(selected.status) ? <Button variant="destructive" onClick={() => void cancel()}><Ban size={16} className="mr-2" />Annuleren</Button> : null}
              </div>
              {selected.errorCode ? <div className="flex gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm"><AlertTriangle size={18} className="shrink-0 text-destructive" />{selected.errorCode}</div> : null}
              <div className="space-y-2">
                {results.map((result, index) => <div key={`${result.repository}-${index}`} className="rounded-lg border p-3">
                  <div className="flex items-center justify-between gap-2"><strong className="text-sm">{result.repository}</strong>{result.status === "succeeded" ? <CheckCircle2 size={17} className="text-emerald-600" /> : <AlertTriangle size={17} className="text-amber-600" />}</div>
                  <p className="mt-1 text-xs text-muted-foreground">{result.summary ?? result.errorCode ?? result.status}</p>
                  {result.detail?.findings?.length ? <ul className="mt-2 space-y-1 text-xs">{result.detail.findings.map((finding) => <li key={finding.code}>• {finding.message}</li>)}</ul> : null}
                </div>)}
              </div>
              {nextCursor ? <Button variant="outline" onClick={() => void loadResults(nextCursor, true)}>Volgende 5 laden</Button> : null}
            </> : <p className="text-sm text-muted-foreground">Geen job geselecteerd.</p>}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default RepositoryAnalysisJobs;
