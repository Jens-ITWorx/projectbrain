"use client";

import { useCallback, useEffect, useState } from "react";
import { GitBranch, Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { realClient, type EvidenceGraphResponse } from "@/shared/api/realClient";

export const EvidenceGraphSummary = ({ projectId }: { projectId: string }) => {
  const [graph, setGraph] = useState<EvidenceGraphResponse>();
  const [loading, setLoading] = useState(projectBrainClientMode === "real");
  const [error, setError] = useState<string>();
  const load = useCallback(async () => {
    setLoading(true);
    try { setGraph((await realClient.operatingSystem.getEvidenceGraph(projectId)).data); setError(undefined); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Evidence kon niet worden samengebracht."); }
    finally { setLoading(false); }
  }, [projectId]);
  useEffect(() => { if (projectBrainClientMode === "real") void load(); }, [load]);
  if (projectBrainClientMode !== "real") return null;
  return <Card>
    <CardHeader className="pb-3"><div className="flex items-start justify-between gap-3"><div><CardTitle className="flex items-center gap-2"><GitBranch size={18} />Evidence graph</CardTitle><CardDescription>Van werk naar delivery, validatie, PR, merge en runtimebewijs. Ontbrekende stappen blijven zichtbaar als ontbrekend bewijs.</CardDescription></div><Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>{loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}Bijwerken</Button></div></CardHeader>
    <CardContent className="space-y-3">
      {loading && !graph ? <p className="text-sm text-muted-foreground">Evidence graph laden…</p> : null}
      {error ? <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">Evidence graph is tijdelijk niet beschikbaar. {error}</p> : null}
      {graph ? <>
        <div className="flex flex-wrap gap-2"><Badge variant="secondary">{graph.chains.length} werkketen(en)</Badge><Badge variant="outline">{graph.nodes.length} bewijsstappen</Badge><Badge variant="outline">{graph.edges.length} relaties</Badge></div>
        {graph.chains.length ? <div className="space-y-2">{graph.chains.slice(0, 8).map((chain) => <div key={chain.workId} className="rounded-md border p-3"><div className="flex items-center justify-between gap-2"><p className="truncate text-sm font-semibold">{chain.title}</p><Badge variant={chain.stages.some((stage) => stage.status === "failed") ? "destructive" : "secondary"}>{chain.status}</Badge></div><div className="mt-2 flex flex-wrap items-center gap-1.5">{chain.stages.map((stage, index) => <span key={stage.nodeId} className="inline-flex items-center gap-1 text-xs"><span className="rounded bg-muted px-2 py-1"><ShieldCheck size={11} className="mr-1 inline" />{stage.type}: {stage.status}</span>{index < chain.stages.length - 1 ? <span className="text-muted-foreground">→</span> : null}</span>)}</div></div>)}</div> : <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">Er is nog geen volledige requirement-to-runtime keten opgebouwd.</p>}
      </> : null}
    </CardContent>
  </Card>;
};
