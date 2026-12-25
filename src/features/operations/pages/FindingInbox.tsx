import { valueLabel } from "@/shared/lib/valueLabels";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Bot, CheckCircle2, ChevronDown, Copy, ExternalLink, GitPullRequestArrow, Loader2, RefreshCw, SearchCheck, ShieldAlert, SlidersHorizontal } from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/ui/PageHeader";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { httpClient } from "@/shared/api/httpClient";
import { showError, showSuccess } from "@/utils/toast";
import { getUserFacingError } from "@/shared/lib/userFacingError";
import { formatFindingTimestamp, getFindingEvidenceAge, latestObservedOccurrence } from "@/shared/lib/findingEvidenceAge";
import { getFindingRemediationPresentation } from "@/shared/lib/findingRemediationPresentation";

type Severity = "info" | "warning" | "critical";
type FindingStatus = "new" | "triaged" | "issue_open" | "investigating" | "planned" | "fixing" | "verifying" | "resolved" | "regressed" | "suppressed";
type Investigation = { id: string; status: string; deliveryPlan?: { id: string; slug: string; title: string; status: string; approvalState: string } };
type FindingEvidence = {
  runUrl?: string; workflow?: string; branch?: string; event?: string; conclusion?: string;
  consecutiveFailures?: number; completedAt?: string; scope?: string; kind?: string;
};
type FindingOccurrence = { observed: boolean; detailJson?: { evidence?: FindingEvidence }; createdAt: string };
type Finding = {
  id: string; title: string; message: string; owner: string; repository: string; ruleCode: string; severity: Severity; status: FindingStatus;
  confidence: number; riskScore: number; occurrenceCount: number; clearCount: number; firstSeenAt: string; lastSeenAt: string;
  issueLink?: { issueNumber: number; issueUrl: string; state: string; lastSyncedAt: string };
  investigations: Investigation[];
  occurrences?: FindingOccurrence[];
};
type FindingPage = { items: Finding[]; nextCursor?: string };
type Policy = {
  enabled: boolean; issueSyncMode: "manual" | "review" | "automatic"; minimumSeverity: Severity; minimumOccurrences: number;
  maxIssuesPerRun: number; autoCloseResolved: boolean; autoReopenRegressed: boolean; scheduledAnalysis: boolean; scheduleMinutes: number;
};

const severityLabel: Record<Severity, string> = { info: "Info", warning: "Waarschuwing", critical: "Kritiek" };
const statusLabel: Record<FindingStatus, string> = {
  new: "Nieuw", triaged: "Beoordeeld", issue_open: "Issue open", investigating: "In onderzoek", planned: "Gepland",
  fixing: "In uitvoering", verifying: "Verificatie", resolved: "Opgelost", regressed: "Teruggekeerd", suppressed: "Onderdrukt",
};
const severityClass: Record<Severity, string> = {
  info: "border-info/30 bg-info/10 text-info", warning: "border-warning/30 bg-warning/10 text-warning", critical: "border-destructive/30 bg-destructive/10 text-destructive",
};
const mutableStatuses = new Set<FindingStatus>(["new", "triaged", "issue_open", "investigating", "regressed"]);
const findingEvidence = (finding: Finding) => latestObservedOccurrence(finding.occurrences)?.detailJson?.evidence;

const FindingInbox = () => {
  const { projectId = "" } = useParams();
  const [searchParams] = useSearchParams();
  const requestedSeverity = searchParams.get("severity");
  const requestedStatus = searchParams.get("status");
  const targetFindingId = searchParams.get("finding");
  const [findings, setFindings] = useState<Finding[]>([]);
  const [policy, setPolicy] = useState<Policy>();
  const [severity, setSeverity] = useState(requestedSeverity && ["info", "warning", "critical"].includes(requestedSeverity) ? requestedSeverity : "all");
  const [status, setStatus] = useState(requestedStatus && [...Object.keys(statusLabel), "active", "all"].includes(requestedStatus) ? requestedStatus : "active");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string>();
  const [loadError, setLoadError] = useState<string>();
  const [policyError, setPolicyError] = useState<string>();
  const [policyOpen, setPolicyOpen] = useState(false);
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [busyId, setBusyId] = useState<string>();
  const [suppressTarget, setSuppressTarget] = useState<Finding>();
  const [suppressionReason, setSuppressionReason] = useState("");

  const query = useMemo(() => {
    const params = new URLSearchParams({ limit: "50" });
    if (severity !== "all") params.set("severity", severity);
    if (status === "active") params.set("status", "new,triaged,issue_open,investigating,planned,fixing,verifying,regressed");
    else if (status !== "all") params.set("status", status);
    return params.toString();
  }, [severity, status]);

  const refresh = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    setLoadError(undefined);
    setPolicyError(undefined);
    setFindings([]);
    setNextCursor(undefined);
    try {
      const [findingResult, policyResult] = await Promise.allSettled([
        httpClient.get<FindingPage>(`/api/projects/${projectId}/findings?${query}`),
        httpClient.get<Policy>(`/api/projects/${projectId}/finding-automation-policy`),
      ]);
      if (findingResult.status === "rejected") throw findingResult.reason;
      const findingResponse = findingResult.value;
      setFindings(findingResponse.data.items);
      setNextCursor(findingResponse.data.nextCursor);
      if (policyResult.status === "fulfilled") setPolicy(policyResult.value.data);
      else {
        setPolicy(undefined);
        setPolicyError(getUserFacingError(policyResult.reason, "Het closed-loopbeleid kon niet worden geladen."));
      }
    } catch (error) {
      const message = getUserFacingError(error, "De Finding Inbox kon niet worden geladen.");
      setLoadError(message);
      showError(message);
    } finally { setLoading(false); }
  }, [projectId, query]);

  const loadMore = async () => {
    if (!projectId || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    setLoadError(undefined);
    try {
      const response = await httpClient.get<FindingPage>(`/api/projects/${projectId}/findings?${query}&cursor=${encodeURIComponent(nextCursor)}`);
      setFindings((current) => {
        const existing = new Set(current.map((item) => item.id));
        return [...current, ...response.data.items.filter((item) => !existing.has(item.id))];
      });
      setNextCursor(response.data.nextCursor);
    } catch (error) {
      const message = getUserFacingError(error, "Meer bevindingen laden is mislukt.");
      setLoadError(message);
      showError(message);
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    if (loading || !targetFindingId) return;
    document.getElementById(`finding-${targetFindingId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [loading, targetFindingId]);

  const runAction = async (findingId: string, action: "issue" | "investigations") => {
    setBusyId(findingId);
    try {
      await httpClient.post(`/api/projects/${projectId}/findings/${findingId}/${action}`, {});
      showSuccess(action === "issue" ? "Het Gitea-issue is aangemaakt of bijgewerkt." : "Het compacte onderzoekspakket staat klaar voor ChatGPT.");
      await refresh();
    } catch (error) { showError(getUserFacingError(error, "De actie kon niet worden uitgevoerd.")); }
    finally { setBusyId(undefined); }
  };

  const suppress = async () => {
    if (!suppressTarget || suppressionReason.trim().length < 3) return;
    setBusyId(suppressTarget.id);
    try {
      await httpClient.post(`/api/projects/${projectId}/findings/${suppressTarget.id}/suppress`, { reason: suppressionReason.trim() });
      showSuccess("De bevinding is met reden onderdrukt.");
      setSuppressTarget(undefined);
      setSuppressionReason("");
      await refresh();
    } catch (error) { showError(getUserFacingError(error, "Onderdrukken is mislukt.")); }
    finally { setBusyId(undefined); }
  };

  const copyInvestigationPrompt = async (finding: Finding, investigation: Investigation) => {
    await navigator.clipboard.writeText(`Gebruik de gekoppelde ProjectBrain-app om onderzoek ${investigation.id} voor finding ${finding.id} te laden. Analyseer het begrensde evidence pack, sla diagnose en root cause op, en maak daarna een approval-gated leveringsplan. Voer geen codewijzigingen uit voordat ik dat plan in ProjectBrain heb goedgekeurd.`);
    showSuccess("De gesloten-loopopdracht is gekopieerd. Plak ze in ChatGPT met de ProjectBrain-app actief.");
  };

  const savePolicy = async () => {
    if (!policy) return;
    setSavingPolicy(true);
    try {
      const response = await httpClient.put<Policy>(`/api/projects/${projectId}/finding-automation-policy`, policy);
      setPolicy(response.data);
      showSuccess("Het closed-loopbeleid is opgeslagen.");
    } catch (error) { showError(getUserFacingError(error, "Het beleid kon niet worden opgeslagen.")); }
    finally { setSavingPolicy(false); }
  };

  const remediation = useMemo(() => findings.map((finding) => ({ finding, presentation: getFindingRemediationPresentation({ status: finding.status, deliveryStatus: finding.investigations[0]?.deliveryPlan?.status, approvalState: finding.investigations[0]?.deliveryPlan?.approvalState }) })), [findings]);
  const counts = useMemo(() => ({
    relevant: findings.length,
    resolving: remediation.filter((item) => item.presentation.state === "working").length,
    needsDecision: remediation.filter((item) => item.presentation.requiresHumanAttention).length,
  }), [findings.length, remediation]);

  return <div className="space-y-6">
    <PageHeader title="Bevindingen" subtitle="Wat relevant is, wat ProjectBrain al oplost en alleen de beslissingen die jij werkelijk moet nemen." />

    <div className="grid gap-3 sm:grid-cols-3">
      <Card><CardContent className="flex items-center gap-3 p-4"><ShieldAlert className="text-destructive" /><div><strong className="text-xl">{loading ? "—" : counts.relevant}</strong><p className="text-xs text-muted-foreground">relevante bevindingen in deze weergave</p></div></CardContent></Card>
      <Card><CardContent className="flex items-center gap-3 p-4"><SearchCheck className="text-info" /><div><strong className="text-xl">{loading ? "—" : counts.resolving}</strong><p className="text-xs text-muted-foreground">worden nu automatisch opgelost</p></div></CardContent></Card>
      {counts.needsDecision ? <Card className="border-warning/30"><CardContent className="flex items-center gap-3 p-4"><GitPullRequestArrow className="text-warning" /><div><strong className="text-xl">{counts.needsDecision}</strong><p className="text-xs text-muted-foreground">wachten op een expliciete beslissing</p></div></CardContent></Card> : null}
    </div>

    <Card>
      <CardHeader><CardTitle className="text-base">Bevindingen</CardTitle><CardDescription>Geen dubbele issues: fingerprints, markers en webhookstatus houden elke bevinding aan precies één Gitea-issue gekoppeld.</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Select value={status} onValueChange={setStatus}><SelectTrigger className="w-48" aria-label="Filter op status"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="active">Alle actieve</SelectItem><SelectItem value="all">Alle statussen</SelectItem>{Object.entries(statusLabel).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent></Select>
          <Select value={severity} onValueChange={setSeverity}><SelectTrigger className="w-48" aria-label="Filter op ernst"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Alle ernstniveaus</SelectItem>{Object.entries(severityLabel).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent></Select>
          <Button variant="outline" disabled={loading} onClick={() => void refresh()}><RefreshCw size={16} className={`mr-2 ${loading ? "animate-spin" : ""}`} />Vernieuwen</Button>
        </div>
        {loading ? <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground"><Loader2 size={18} className="animate-spin" />Bevindingen laden…</div> : null}
        {loadError ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive"><span>{loadError}</span><Button size="sm" variant="outline" onClick={() => void refresh()}>Opnieuw proberen</Button></div> : null}
        {!loading && !loadError && findings.length === 0 ? <div className="rounded-lg border border-dashed p-8 text-center"><CheckCircle2 className="mx-auto mb-3 text-info" /><strong>Geen bevindingen in deze weergave</strong><p className="mt-1 text-sm text-muted-foreground">Start een repositoryanalyse of pas de filters aan.</p></div> : null}
        {remediation.map(({ finding, presentation: remediationPresentation }) => {
          const investigation = finding.investigations[0];
          const evidence = findingEvidence(finding);
          const evidenceAge = getFindingEvidenceAge(evidence?.completedAt);
          return <article id={`finding-${finding.id}`} key={finding.id} className={`rounded-xl border p-4 ${targetFindingId === finding.id ? "border-primary ring-2 ring-primary/20" : ""}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><Badge variant="outline" className={severityClass[finding.severity]}>{severityLabel[finding.severity]}</Badge><Badge variant={remediationPresentation.requiresHumanAttention ? "destructive" : remediationPresentation.state === "working" ? "secondary" : "outline"}>{remediationPresentation.label}</Badge></div><h2 className="mt-2 font-semibold">{finding.title}</h2><p className="mt-1 text-sm text-muted-foreground">{finding.message}</p><p className="mt-2 text-xs text-muted-foreground">{remediationPresentation.detail}</p></div>
              <div className="rounded-lg bg-muted px-3 py-2 text-right"><strong>{finding.riskScore}/100</strong><p className="text-xs text-muted-foreground">risico · {finding.confidence}% zekerheid</p></div>
            </div>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground"><span>{finding.occurrenceCount} {finding.occurrenceCount === 1 ? "scanwaarneming" : "scanwaarnemingen"}, niet noodzakelijk afzonderlijke fouten</span><span>Laatst door scan waargenomen: {formatFindingTimestamp(finding.lastSeenAt)}</span>{investigation ? <span>Onderzoek: {valueLabel(investigation.status)}</span> : null}{investigation?.deliveryPlan ? <span>Oplossing: {valueLabel(investigation.deliveryPlan.status)}</span> : null}</div>
            <div className="mt-2 rounded-lg border px-3 py-2 text-xs text-muted-foreground">
              <p>Brongebeurtenis voltooid: {formatFindingTimestamp(evidenceAge.completedAt)} · {evidenceAge.ageLabel}</p>
              <p className="mt-1">Een recente scan kan dezelfde oudere bron opnieuw waarnemen; dit bewijst geen nieuwe fout.</p>
              {evidenceAge.isOld ? <p className="mt-1 font-medium text-warning ">Bronbewijs ouder dan 7 dagen. Controleer de huidige bronstatus; ouderdom alleen bewijst niet dat de bevinding is opgelost.</p> : !evidenceAge.completedAt ? <p className="mt-1">Geen bruikbare brontijd beschikbaar. De scantijd wordt niet als brontijd gebruikt.</p> : null}
            </div>
            {evidence ? <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border bg-muted/40 px-3 py-2 text-xs">
              {evidence.workflow ? <span><span className="text-muted-foreground">Workflow:</span> {evidence.workflow}</span> : null}
              {evidence.branch ? <span><span className="text-muted-foreground">Branch:</span> <span className="font-mono">{evidence.branch}</span></span> : null}
              {evidence.event ? <span><span className="text-muted-foreground">Event:</span> {evidence.event}</span> : null}
              {evidence.conclusion ? <span><span className="text-muted-foreground">Resultaat:</span> {evidence.conclusion}</span> : null}
              {typeof evidence.consecutiveFailures === "number" ? <span><span className="text-muted-foreground">Opeenvolgend:</span> {evidence.consecutiveFailures}</span> : null}
              {evidence.runUrl ? <Button size="sm" variant="link" className="h-auto p-0 text-xs" asChild><a href={evidence.runUrl} target="_blank" rel="noreferrer">Actions-uitvoering openen<ExternalLink size={12} className="ml-1" /></a></Button> : null}
            </div> : null}
            <div className="mt-4 flex flex-wrap gap-2">
              {mutableStatuses.has(finding.status) ? <Button size="sm" variant={finding.issueLink ? "outline" : "default"} disabled={busyId === finding.id} onClick={() => void runAction(finding.id, "issue")}><GitPullRequestArrow size={15} className="mr-2" />{finding.issueLink ? "Issue synchroniseren" : "Gitea-issue maken"}</Button> : null}
              {mutableStatuses.has(finding.status) && !investigation ? <Button size="sm" variant="outline" disabled={busyId === finding.id} onClick={() => void runAction(finding.id, "investigations")}><Bot size={15} className="mr-2" />Onderzoek voorbereiden</Button> : null}
              {investigation ? <Button size="sm" variant="outline" onClick={() => void copyInvestigationPrompt(finding, investigation)}><Copy size={15} className="mr-2" />ChatGPT-opdracht kopiëren</Button> : null}
              {finding.issueLink ? <Button size="sm" variant="ghost" asChild><a href={finding.issueLink.issueUrl} target="_blank" rel="noreferrer">Issue #{finding.issueLink.issueNumber}<ExternalLink size={14} className="ml-2" /></a></Button> : null}
              {investigation?.deliveryPlan ? <Button size="sm" variant="ghost" asChild><Link to={`/projects/${projectId}/initiatives`}>Levering bekijken</Link></Button> : null}
              {mutableStatuses.has(finding.status) ? <Button size="sm" variant="ghost" className="text-muted-foreground" disabled={busyId === finding.id} onClick={() => setSuppressTarget(finding)}>Onderdrukken</Button> : null}
            </div>
            <details className="mt-3 text-xs text-muted-foreground"><summary className="cursor-pointer">Technische details van bevinding</summary><p className="mt-2 font-mono">{finding.owner}/{finding.repository} · regel {finding.ruleCode} · status {statusLabel[finding.status]}</p></details>
          </article>;
        })}
        {nextCursor ? <div className="flex justify-center pt-2"><Button variant="outline" disabled={loadingMore} onClick={() => void loadMore()}>{loadingMore ? <Loader2 size={16} className="mr-2 animate-spin" /> : null}{loadingMore ? "Meer laden…" : "Meer bevindingen laden"}</Button></div> : null}
      </CardContent>
    </Card>

    {policy ? <Collapsible open={policyOpen} onOpenChange={setPolicyOpen}>
      <Card>
        <CollapsibleTrigger asChild>
          <button type="button" className="flex w-full items-center justify-between gap-3 p-6 text-left" aria-label={policyOpen ? "Closed-loopbeleid inklappen" : "Closed-loopbeleid uitklappen"}>
            <span><span className="flex items-center gap-2 font-semibold"><SlidersHorizontal size={18} />Closed-loopbeleid</span><span className="mt-1 block text-sm text-muted-foreground">Automatisering voor huidige en toekomstige gekoppelde Gitea-repositories.</span></span>
            <ChevronDown size={18} className={`shrink-0 transition-transform ${policyOpen ? "rotate-180" : ""}`} />
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <CardContent className="grid gap-4 border-t pt-6 md:grid-cols-2 xl:grid-cols-4">
            <div className="pb-tile flex items-center justify-between p-3"><Label htmlFor="loop-enabled">Automatisering actief</Label><Switch id="loop-enabled" checked={policy.enabled} onCheckedChange={(enabled) => setPolicy({ ...policy, enabled })} /></div>
            <div className="space-y-2"><Label>Issuebeleid</Label><Select value={policy.issueSyncMode} onValueChange={(issueSyncMode: Policy["issueSyncMode"]) => setPolicy({ ...policy, issueSyncMode })}><SelectTrigger aria-label="Issuebeleid"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="manual">Handmatig</SelectItem><SelectItem value="review">Na beoordeling</SelectItem><SelectItem value="automatic">Automatisch</SelectItem></SelectContent></Select></div>
            <div className="space-y-2"><Label>Minimale ernst</Label><Select value={policy.minimumSeverity} onValueChange={(minimumSeverity: Severity) => setPolicy({ ...policy, minimumSeverity })}><SelectTrigger aria-label="Minimale ernst"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="info">Info</SelectItem><SelectItem value="warning">Waarschuwing</SelectItem><SelectItem value="critical">Kritiek</SelectItem></SelectContent></Select></div>
            <div className="space-y-2"><Label htmlFor="occurrences">Waarnemingen voor issue</Label><Input id="occurrences" type="number" min={1} max={20} value={policy.minimumOccurrences} onChange={(event) => setPolicy({ ...policy, minimumOccurrences: Number(event.target.value) })} /></div>
            <div className="space-y-2"><Label htmlFor="issue-cap">Maximum aantal issues per uitvoering</Label><Input id="issue-cap" type="number" min={1} max={25} value={policy.maxIssuesPerRun} onChange={(event) => setPolicy({ ...policy, maxIssuesPerRun: Number(event.target.value) })} /></div>
            <div className="pb-tile flex items-center justify-between p-3"><Label htmlFor="scheduled">Periodieke scan</Label><Switch id="scheduled" checked={policy.scheduledAnalysis} onCheckedChange={(scheduledAnalysis) => setPolicy({ ...policy, scheduledAnalysis })} /></div>
            <div className="space-y-2"><Label htmlFor="schedule">Scaninterval (minuten)</Label><Input id="schedule" type="number" min={60} max={43200} value={policy.scheduleMinutes} onChange={(event) => setPolicy({ ...policy, scheduleMinutes: Number(event.target.value) })} /></div>
            <div className="pb-tile flex items-center justify-between p-3"><Label htmlFor="auto-close">Issue sluiten na bewijs</Label><Switch id="auto-close" checked={policy.autoCloseResolved} onCheckedChange={(autoCloseResolved) => setPolicy({ ...policy, autoCloseResolved })} /></div>
            <div className="pb-tile flex items-center justify-between p-3"><Label htmlFor="auto-reopen">Issue heropenen bij regressie</Label><Switch id="auto-reopen" checked={policy.autoReopenRegressed} onCheckedChange={(autoReopenRegressed) => setPolicy({ ...policy, autoReopenRegressed })} /></div>
            <div className="flex flex-wrap items-end gap-3"><Button onClick={() => void savePolicy()} disabled={savingPolicy}>{savingPolicy ? <Loader2 size={16} className="mr-2 animate-spin" /> : null}Beleid opslaan</Button><Button variant="outline" asChild><Link to={`/projects/${projectId}/analysis-jobs`}>Analyses</Link></Button></div>
          </CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible> : policyError ? <Card className="border-warning/30"><CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm"><span>Closed-loopbeleid niet beschikbaar: {policyError}</span><Button size="sm" variant="outline" onClick={() => void refresh()}>Opnieuw laden</Button></CardContent></Card> : null}
    <Dialog open={Boolean(suppressTarget)} onOpenChange={(open) => { if (!open) { setSuppressTarget(undefined); setSuppressionReason(""); } }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Bevinding onderdrukken</DialogTitle><DialogDescription>Leg vast waarom deze uitzondering verantwoord is. De reden blijft auditbaar; een nieuwe regressie kan later opnieuw worden geactiveerd.</DialogDescription></DialogHeader>
        <div className="space-y-2"><Label htmlFor="suppression-reason">Reden</Label><Textarea id="suppression-reason" value={suppressionReason} onChange={(event) => setSuppressionReason(event.target.value)} placeholder="Bijvoorbeeld: geaccepteerd risico omdat…" rows={5} /></div>
        <DialogFooter><Button variant="outline" onClick={() => setSuppressTarget(undefined)}>Annuleren</Button><Button variant="destructive" disabled={suppressionReason.trim().length < 3 || busyId === suppressTarget?.id} onClick={() => void suppress()}>{busyId === suppressTarget?.id ? <Loader2 size={16} className="mr-2 animate-spin" /> : null}Onderdrukken</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </div>;
};

export default FindingInbox;
