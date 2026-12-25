"use client";

import { getUserFacingError } from "@/shared/lib/userFacingError";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, BookOpen, CheckCircle2, Clock3, RefreshCw, ShieldCheck } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { realClient, type ProjectKnowledgeResponse } from "@/shared/api/realClient";

const freshnessVariant = (freshness: ProjectKnowledgeResponse["freshness"]) => freshness === "fresh" ? "secondary" : freshness === "watch" ? "outline" : "destructive";
const freshnessLabel = (freshness: ProjectKnowledgeResponse["freshness"]) => freshness === "fresh" ? "Actueel" : freshness === "watch" ? "Controleren" : "Verouderd";
const authorityLabel = (authority: string) => ({ runtime: "Runtimebewijs", repository: "Repositorybewijs", verified_evidence: "Geverifieerd bewijs", approved_knowledge: "Goedgekeurde kennis", memory: "Werkgeheugen", roadmap: "Projectplan" }[authority] ?? authority);
const sourceLabel = (source: string) => ({ generated: "gegenereerd", "generated execution snapshot": "uitvoeringssnapshot", git: "repository", repository: "repository", manual: "handmatig" }[source.toLowerCase()] ?? source);
const typeLabel = (type: string) => ({ dna: "Project-DNA", goal: "Doel", objective: "Doel", requirement: "Requirement", constraint: "Constraint", architecture: "Architectuur", decision: "Beslissing", documentation: "Documentatie", memory: "Geheugen", context_pack: "Contextpakket", evidence: "Bewijs", roadmap: "Projectplan" }[type.toLowerCase()] ?? type.replaceAll("_", " "));

const truthSection = (type: string) => {
  const normalized = type.toLowerCase();
  if (normalized.includes("goal") || normalized.includes("objective") || normalized === "dna") return "Doel";
  if (normalized.includes("requirement")) return "Requirements";
  if (normalized.includes("constraint")) return "Constraints";
  if (normalized.includes("architect")) return "Architectuur";
  if (normalized.includes("decision")) return "Beslissingen";
  return undefined;
};

export const ProjectKnowledgeCenter = ({ projectId }: { projectId: string }) => {
  const [knowledge, setKnowledge] = useState<ProjectKnowledgeResponse>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [showAll, setShowAll] = useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    try { setKnowledge((await realClient.operatingSystem.getProjectKnowledge(projectId)).data); setError(undefined); }
    catch (cause) { setError(getUserFacingError(cause, "Project knowledge kon niet worden geladen.")); }
    finally { setLoading(false); }
  }, [projectId]);
  useEffect(() => { void load(); }, [load]);

  const primaryTruth = useMemo(() => {
    const groups = new Map<string, ProjectKnowledgeResponse["entries"]>();
    for (const entry of knowledge?.entries ?? []) {
      const section = truthSection(entry.type);
      if (!section) continue;
      const current = groups.get(section) ?? [];
      current.push(entry);
      groups.set(section, current);
    }
    return ["Doel", "Requirements", "Constraints", "Architectuur", "Beslissingen"].map((label) => ({ label, entries: groups.get(label) ?? [] })).filter((group) => group.entries.length);
  }, [knowledge]);
  const supportingEntries = useMemo(() => (knowledge?.entries ?? []).filter((item) => !truthSection(item.type) && item.type !== "context_pack"), [knowledge]);
  const visibleEntries = showAll ? supportingEntries.slice(0, 100) : supportingEntries.slice(0, 10);
  const staleCount = (knowledge?.entries ?? []).filter((item) => item.freshness === "stale").length;

  if (projectBrainClientMode !== "real") return null;
  return <div className="space-y-4">
    <Card className={knowledge?.unresolvedConflictCount ? "border-warning/30" : ""}>
      <CardHeader className="pb-3"><div className="flex flex-wrap items-start justify-between gap-3"><div><CardTitle className="flex items-center gap-2"><BookOpen size={18} />Vastgestelde projectkennis</CardTitle><CardDescription>Wat ProjectBrain nu als de belangrijkste waarheid over doel, requirements, constraints, architectuur en beslissingen beschouwt.</CardDescription></div><Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw size={14} className={loading ? "animate-spin" : ""} />Vernieuwen</Button></div></CardHeader>
      <CardContent className="space-y-4">
        {loading && !knowledge ? <p className="text-sm text-muted-foreground">Vastgestelde projectkennis laden…</p> : null}
        {error ? <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{error}</div> : null}
        {knowledge ? <>
          <div className="flex flex-wrap items-center gap-2"><Badge variant={freshnessVariant(knowledge.freshness)}>{freshnessLabel(knowledge.freshness)}</Badge><span className="text-sm text-muted-foreground">Bijgewerkt {new Date(knowledge.generatedAt).toLocaleString("nl-BE")}</span>{knowledge.unresolvedConflictCount ? <Badge variant="outline"><AlertTriangle size={12} />{knowledge.unresolvedConflictCount} {knowledge.unresolvedConflictCount === 1 ? "conflict" : "conflicten"}</Badge> : <Badge variant="secondary"><CheckCircle2 size={12} />Geen onopgeloste conflicten</Badge>}{staleCount ? <Badge variant="outline">{staleCount} verouderd</Badge> : null}</div>
          {knowledge.unresolvedConflictCount ? <div className="rounded-md border border-warning/30 bg-warning/10 p-3 text-sm text-warning"><p className="font-semibold">Niet alle bronnen zijn het eens</p><p className="mt-1">Repository- en runtimebewijs krijgen voorrang wanneer die verifieerbaar zijn. Alleen echte twijfel wordt menselijke aandacht.</p><ul className="mt-2 space-y-1 text-xs">{knowledge.conflicts.filter((item) => item.status === "attention").slice(0, 4).map((item) => <li key={item.id}>{item.summary}</li>)}</ul></div> : null}

          {primaryTruth.length ? <div className="grid gap-3 lg:grid-cols-2">{primaryTruth.map((group) => <section key={group.label} className="pb-tile p-4"><h3 className="font-semibold">{group.label}</h3><div className="mt-3 space-y-3">{group.entries.slice(0, 5).map((item) => <div key={item.id}><div className="flex items-start justify-between gap-2"><p className="text-sm font-medium">{item.title}</p><Badge variant={item.conflicts.length ? "outline" : freshnessVariant(item.freshness)}>{item.conflicts.length ? "Conflict" : freshnessLabel(item.freshness)}</Badge></div><p className="mt-1 text-sm leading-5 text-muted-foreground">{item.summary}</p><p className="mt-1 text-xs text-muted-foreground">{authorityLabel(item.authority)}{item.lastVerified ? ` · geverifieerd ${new Date(item.lastVerified).toLocaleDateString("nl-BE")}` : ""}</p></div>)}</div></section>)}</div> : <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Er zijn nog geen kernitems als doel, vereisten, randvoorwaarden, architectuur of beslissingen ingedeeld. Ondersteunende kennis blijft hieronder beschikbaar.</p>}
        </> : null}
      </CardContent>
    </Card>

    {knowledge ? <details className="rounded-xl border bg-card"><summary className="cursor-pointer list-none p-4 text-sm font-medium">Bronnen en ondersteunende kennis ({supportingEntries.length})</summary><div className="space-y-3 border-t p-4"><div className="grid gap-2 md:grid-cols-2">{visibleEntries.map((item) => <div key={item.id} className="pb-tile p-3"><div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><p className="truncate text-sm font-semibold">{item.title}</p><p className="mt-0.5 text-xs text-muted-foreground">{typeLabel(item.type)} · {sourceLabel(item.source)}</p></div><Badge variant={item.conflicts.length ? "outline" : freshnessVariant(item.freshness)}>{item.conflicts.length ? `${item.conflicts.length} conflict` : freshnessLabel(item.freshness)}</Badge></div><p className="mt-2 line-clamp-3 text-sm text-muted-foreground">{item.summary}</p><div className="mt-2 flex flex-wrap gap-2 text-xs text-muted-foreground"><span className="inline-flex items-center gap-1"><ShieldCheck size={12} />{authorityLabel(item.authority)}</span>{item.confidence !== undefined ? <span>{item.confidence}% zekerheid</span> : null}{item.lastVerified ? <span className="inline-flex items-center gap-1"><Clock3 size={12} />{new Date(item.lastVerified).toLocaleDateString("nl-BE")}</span> : null}</div><details className="mt-2 text-xs"><summary className="cursor-pointer text-muted-foreground">Bron en provenance</summary><pre className="mt-2 max-h-32 overflow-auto rounded bg-muted p-2 whitespace-pre-wrap">{JSON.stringify(item.provenance, null, 2)}</pre></details></div>)}</div>{supportingEntries.length > visibleEntries.length || showAll ? <Button size="sm" variant="outline" onClick={() => setShowAll((value) => !value)}>{showAll ? "Minder tonen" : "Alle kennis tonen"}</Button> : null}</div></details> : null}
  </div>;
};
