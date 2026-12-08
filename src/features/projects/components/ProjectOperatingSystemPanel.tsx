"use client";

import { useState } from "react";
import { ArrowRight, CheckCircle2, CircleAlert, GitBranch, Loader2, RefreshCw, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input } from "@/components/ui";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { realClient, type CommandIntent } from "@/shared/api/realClient";
import type { ProjectOperatingSystemState } from "@/features/projects/hooks/useProjectOperatingSystem";

export const ProjectOperatingSystemPanel = ({ projectId, operatingSystem }: { projectId: string; operatingSystem: ProjectOperatingSystemState & { refresh: () => Promise<void> } }) => {
  const { graph, completion, simulation, pulse, loading, error: operatingSystemError, refresh } = operatingSystem;
  const [command, setCommand] = useState("");
  const [intent, setIntent] = useState<CommandIntent>();
  const [applied, setApplied] = useState(false);
  const [applying, setApplying] = useState(false);
  const [commandError, setCommandError] = useState<string>();
  const error = commandError ?? operatingSystemError;

  const interpret = async () => {
    if (!command.trim()) return;
    setApplied(false);
    try {
      const result = await realClient.operatingSystem.interpretCommand(command, projectId);
      if ("intent" in result.data) setIntent(result.data.intent);
      setCommandError(undefined);
    } catch (caught) { setCommandError(caught instanceof Error ? caught.message : "De opdracht kon niet worden geïnterpreteerd."); }
  };

  const apply = async () => {
    if (!command.trim() || !intent || intent.objective === "unknown" || applying) return;
    setApplying(true);
    try {
      const result = await realClient.operatingSystem.interpretCommand(command, projectId, true);
      if ("intent" in result.data) {
        setIntent(result.data.intent);
        setApplied(Boolean(result.data.applied));
      }
      setCommandError(undefined);
      await refresh();
    } catch (caught) {
      setCommandError(caught instanceof Error ? caught.message : "De opdracht kon niet veilig worden toegepast.");
    } finally {
      setApplying(false);
    }
  };

  if (projectBrainClientMode !== "real") return null;

  // A partial read remains useful, but it must never turn the project overview
  // into an error screen when an older or recovering backend omits a derived
  // relationship on an otherwise valid work-graph node.
  const nextWork = graph?.ready?.[0];
  const downstreamCount = nextWork?.dependents?.length ?? 0;
  const graphCounts = graph?.counts ?? { total: 0, ready: 0, running: 0, waiting: 0, needsUser: 0, blocked: 0, done: 0, future: 0 };
  const definitionRequirements = completion?.requirements ?? [];
  const simulationRisks = simulation?.risks ?? [];
  const pulseCounts = pulse?.counts ?? { meaningful: 0, completed: 0, active: 0, blockers: 0 };

  return <Card>
    <CardHeader>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><CardTitle className="flex items-center gap-2"><Sparkles size={18} />Projectbesturing</CardTitle><CardDescription>Werk, bewijs, Definition of Done en de volgende actie komen uit dezelfde actuele projecttoestand.</CardDescription></div>
        <Button variant="outline" size="sm" onClick={() => void refresh()} disabled={loading}><RefreshCw size={14} className={loading ? "animate-spin" : ""} />Bijwerken</Button>
      </div>
    </CardHeader>
    <CardContent className="space-y-4">
      {error ? <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">De laatst bevestigde toestand blijft zichtbaar. {error}</div> : null}
      {loading && !graph ? <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 size={15} className="animate-spin" />Projectbesturing laden…</div> : null}
      {graph ? <>
        <div className="grid gap-2 sm:grid-cols-4">
          <div className="rounded-lg border bg-primary/5 p-3"><p className="text-2xl font-semibold">{graphCounts.ready}</p><p className="text-xs text-muted-foreground">direct uitvoerbaar</p></div>
          <div className="rounded-lg border p-3"><p className="text-2xl font-semibold">{graphCounts.running}</p><p className="text-xs text-muted-foreground">bezig</p></div>
          <div className="rounded-lg border p-3"><p className="text-2xl font-semibold">{graphCounts.waiting}</p><p className="text-xs text-muted-foreground">wacht op afhankelijkheid</p></div>
          <div className={graphCounts.needsUser ? "rounded-lg border border-amber-300 bg-amber-50/40 p-3" : "rounded-lg border p-3"}><p className="text-2xl font-semibold">{graphCounts.needsUser}</p><p className="text-xs text-muted-foreground">jouw beslissing</p></div>
        </div>
        <div className="grid gap-3 lg:grid-cols-[1.1fr_0.9fr]">
          <div className={`rounded-lg border p-4 ${completion?.status === "complete" ? "border-emerald-300 bg-emerald-50/40" : ""}`}>
            <div className="flex items-start gap-3">{completion?.status === "complete" ? <CheckCircle2 className="mt-0.5 text-emerald-700" size={18} /> : <CircleAlert className="mt-0.5 text-amber-700" size={18} />}<div className="min-w-0"><p className="font-semibold">{completion?.status === "complete" ? "Project voldoet aan Definition of Done" : "Project is nog niet klaar"}</p><p className="mt-1 text-sm text-muted-foreground">{completion?.summary ?? "Definition of Done wordt gecontroleerd."}</p></div></div>
            {completion ? <div className="mt-3 flex flex-wrap gap-2">{definitionRequirements.filter((item) => item.required).map((item) => <Badge key={item.key} variant={item.satisfied ? "secondary" : "outline"}>{item.satisfied ? "✓" : "○"} {item.label}</Badge>)}</div> : null}
          </div>
          <div className="rounded-lg border p-4"><p className="font-semibold">Auto Mode vooruitblik</p><p className="mt-1 text-sm text-muted-foreground">{simulation?.summary ?? "Simulatie wordt berekend vanuit het echte werk."}</p>{simulationRisks.length ? <p className="mt-2 text-xs text-amber-700">{simulation?.highRiskOperations ?? simulationRisks.length} hoog-risico actie(s) zichtbaar.</p> : null}</div>
        </div>
        {nextWork ? <div className="rounded-lg border bg-muted/20 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-semibold">Waarom dit de volgende stap is</p><p className="mt-1 text-sm text-muted-foreground">{nextWork.title} scoort het hoogst op prioriteit en downstream-impact.</p></div><Badge>{nextWork.scope}</Badge></div><p className="mt-2 text-xs text-muted-foreground">{downstreamCount ? `Ontgrendelt ${downstreamCount} downstream werkitem(s).` : "Heeft geen open afhankelijkheid."}</p></div> : null}
        <div className="flex flex-wrap gap-2"><Button asChild size="sm"><Link to={`/projects/${projectId}/attention`}>Aandacht <ArrowRight size={13} /></Link></Button><Button asChild size="sm" variant="outline"><Link to={`/projects/${projectId}/results`}>Resultaten <ArrowRight size={13} /></Link></Button><Button asChild size="sm" variant="outline"><Link to={`/projects/${projectId}/auto`}>Auto Mode <ArrowRight size={13} /></Link></Button></div>
      </> : null}
      {pulse ? <div className="rounded-lg border border-dashed p-3"><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Project Pulse</p><p className="mt-1 text-sm">{pulse.nextLikelyAction}</p><p className="mt-1 text-xs text-muted-foreground">{pulseCounts.completed} betekenisvolle afrondingen · {pulseCounts.blockers} nieuwe blokkades in het recente venster.</p></div> : null}
      <details className="rounded-lg border p-3"><summary className="cursor-pointer text-sm font-medium">Geef een opdracht in gewone taal</summary><div className="mt-3 flex flex-col gap-2 sm:flex-row"><Input value={command} onChange={(event) => setCommand(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void interpret(); }} placeholder="Bijv. Continue this project but don't deploy" aria-label="Projectopdracht" /><Button onClick={() => void interpret()} disabled={!command.trim()}>Interpreteren</Button></div>{intent ? <div className="mt-3 rounded-lg bg-muted/30 p-3 text-sm"><p className="font-semibold">{intent.interpretation}</p><p className="mt-1 text-xs text-muted-foreground">Scope: {intent.allowedScope?.join(" + ") ?? "onbekend"} · deployment: {intent.policy?.deploy ?? "onbekend"} · zekerheid: {intent.confidence}%</p>{intent.objective !== "unknown" ? <div className="mt-3 flex flex-wrap items-center gap-2"><Button size="sm" onClick={() => void apply()} disabled={applying}>{applying ? "Toepassen…" : "Opdracht toepassen"}</Button><span className="text-xs text-muted-foreground">Dezelfde normale Auto Mode-policy blijft van kracht; er wordt geen vrije uitvoeringsroute geopend.</span></div> : null}{applied ? <p className="mt-2 text-xs font-medium text-emerald-700" role="status">Opdracht toegepast. De actuele projecttoestand is opnieuw geladen.</p> : null}</div> : null}</details>
      <details className="rounded-lg border p-3"><summary className="cursor-pointer text-sm font-medium">Technische werkgraph</summary><div className="mt-3 grid gap-2 text-xs text-muted-foreground sm:grid-cols-3"><span className="flex items-center gap-1"><GitBranch size={13} />{graph?.nodes?.length ?? 0} nodes</span><span>{graph?.parallelGroups?.length ?? 0} veilige uitvoeringsgroep(en)</span><span>Bijgewerkt {graph ? new Date(graph.generatedAt).toLocaleTimeString("nl-BE") : "—"}</span></div></details>
    </CardContent>
  </Card>;
};
