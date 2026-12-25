"use client";

import { getUserFacingError } from "@/shared/lib/userFacingError";
import { useCallback, useEffect, useState } from "react";
import { Activity, ArrowRight, Loader2, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { realClient, type ProjectPulse } from "@/shared/api/realClient";

type WindowKey = "24h" | "7d" | "30d";

const windowLabel: Record<WindowKey, string> = { "24h": "Vandaag", "7d": "Deze week", "30d": "Deze maand" };

export const PortfolioPulseSummary = () => {
  const [window, setWindow] = useState<WindowKey>("7d");
  const [pulse, setPulse] = useState<{ generatedAt: string; window: string; projects: Array<{ projectId: string; projectName: string; pulse: ProjectPulse }>; significantCompletions: Array<Record<string, unknown>> }>();
  const [loading, setLoading] = useState(projectBrainClientMode === "real");
  const [error, setError] = useState<string>();

  const load = useCallback(async (selectedWindow: WindowKey) => {
    if (projectBrainClientMode !== "real") return;
    setLoading(true);
    try {
      setPulse((await realClient.portfolio.getPulse(selectedWindow)).data);
      setError(undefined);
    } catch (cause) {
      setError(getUserFacingError(cause, "De portfolio-pulse kon niet worden geladen."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(window); }, [load, window]);

  if (projectBrainClientMode !== "real") return null;
  const activeProjects = pulse?.projects.filter((item) => item.pulse.counts.active > 0).slice(0, 4) ?? [];
  const blockerProjects = pulse?.projects.filter((item) => item.pulse.counts.blockers > 0).slice(0, 4) ?? [];

  return <Card>
    <CardHeader className="pb-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><CardTitle className="flex items-center gap-2"><Activity size={18} />Portfolio Pulse</CardTitle><CardDescription>Een korte samenvatting van betekenisvolle veranderingen, geen ruwe eventstroom.</CardDescription></div>
        <div className="flex items-center gap-1" role="group" aria-label="Pulseperiode">
          {(Object.keys(windowLabel) as WindowKey[]).map((key) => <Button key={key} size="sm" variant={window === key ? "default" : "outline"} onClick={() => setWindow(key)}>{windowLabel[key]}</Button>)}
          <Button size="icon" variant="ghost" aria-label="Pulse vernieuwen" onClick={() => void load(window)} disabled={loading}>{loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}</Button>
        </div>
      </div>
    </CardHeader>
    <CardContent className="space-y-3">
      {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
      {loading && !pulse ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 size={14} className="animate-spin" />Pulse wordt samengesteld…</p> : null}
      {pulse ? <>
        <div className="grid gap-2 sm:grid-cols-4">
          <div className="pb-tile p-3"><p className="text-xl font-semibold">{pulse.significantCompletions.length}</p><p className="text-xs text-muted-foreground">belangrijke afrondingen</p></div>
          <div className="pb-tile p-3"><p className="text-xl font-semibold">{activeProjects.length}</p><p className="text-xs text-muted-foreground">projecten met actief werk</p></div>
          <div className="pb-tile p-3"><p className="text-xl font-semibold">{blockerProjects.length}</p><p className="text-xs text-muted-foreground">projecten met nieuw signaal</p></div>
          <div className="pb-tile p-3"><p className="text-xl font-semibold">{pulse.projects.length}</p><p className="text-xs text-muted-foreground">projecten in dit venster</p></div>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <div><p className="text-sm font-semibold">Betekenisvol voltooid</p><div className="mt-2 space-y-1.5">{pulse.significantCompletions.slice(0, 4).map((item, index) => <div key={`${String(item.projectId)}:${String(item.at)}:${index}`} className="rounded-md border px-3 py-2"><p className="truncate text-sm font-medium">{String(item.title ?? "Resultaat")}</p><p className="text-xs text-muted-foreground">{String(item.projectName ?? "Project")} · {String(item.summary ?? "")}</p></div>)}{!pulse.significantCompletions.length ? <p className="text-xs text-muted-foreground">Geen betekenisvolle afronding in {windowLabel[window].toLocaleLowerCase()}.</p> : null}</div></div>
          <div><p className="text-sm font-semibold">Nu relevant</p><div className="mt-2 space-y-1.5">{(blockerProjects.length ? blockerProjects : activeProjects).map((item) => <Link key={item.projectId} to={`/projects/${item.projectId}`} className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 hover:border-primary/40"><div className="min-w-0"><p className="truncate text-sm font-medium">{item.projectName}</p><p className="truncate text-xs text-muted-foreground">{item.pulse.nextLikelyAction}</p></div><Badge variant={item.pulse.counts.blockers ? "outline" : "secondary"}>{item.pulse.counts.blockers ? `${item.pulse.counts.blockers} signaal` : "actief"}</Badge><ArrowRight size={13} /></Link>)}{!blockerProjects.length && !activeProjects.length ? <p className="text-xs text-muted-foreground">Geen nieuwe blokkade of actief werk in dit venster.</p> : null}</div></div>
        </div>
      </> : null}
    </CardContent>
  </Card>;
};
