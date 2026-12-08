"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowRight, CheckCircle2, GitPullRequest, Loader2, RotateCw } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, PageHeader } from "@/components/ui";
import { ProjectRouteFallback } from "@/shared/components/ProjectRouteFallback";
import { realClient } from "@/shared/api/realClient";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { useProject } from "@/shared/contexts/ProjectContext";
import { getCurrentValidationResults, type FeatureDelivery } from "@/shared/lib/featureDeliveryModel";
import { isAwaitingResultVerification, isProvenProjectResult, sortNewestDeliveryFirst } from "@/shared/lib/projectResultSemantics";
import { getDeliveryUserPresentation } from "@/shared/lib/userExperience";
import { EvidenceGraphSummary } from "@/features/projects/components/EvidenceGraphSummary";

const ProjectResults = () => {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { projects } = useProject();
  const project = projects.find((item) => item.id === projectId);
  const [deliveries, setDeliveries] = useState<FeatureDelivery[]>([]);
  const [loading, setLoading] = useState(projectBrainClientMode === "real");
  const [error, setError] = useState<string>();

  const load = useCallback(async () => {
    if (!projectId || projectBrainClientMode !== "real") { setLoading(false); return; }
    setLoading(true); setError(undefined);
    try { setDeliveries((await realClient.initiatives.listFeatureDeliveries(projectId)).data); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "De resultaten konden niet worden geladen."); }
    finally { setLoading(false); }
  }, [projectId]);
  useEffect(() => { void load(); }, [load]);

  const completed = useMemo(() => deliveries.filter(isProvenProjectResult).sort(sortNewestDeliveryFirst), [deliveries]);
  const awaitingVerification = useMemo(() => deliveries.filter(isAwaitingResultVerification).sort(sortNewestDeliveryFirst), [deliveries]);
  const released = completed.filter((delivery) => delivery.spec.status === "released").length;
  const verified = completed.filter((delivery) => delivery.spec.status === "verified").length;
  const totalChecks = completed.reduce((total, delivery) => total + (getCurrentValidationResults(delivery.spec)?.filter((item) => item.status === "passed").length ?? 0), 0);

  if (!project || !projectId) return <ProjectRouteFallback projectId={projectId} />;

  return <div className="space-y-6">
    <PageHeader title="Resultaten" subtitle="Wat ProjectBrain daadwerkelijk heeft opgeleverd. Technische bestanden, SHA's en bewijsdetails blijven beschikbaar na openen." actions={<Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}><RotateCw size={14} className={loading ? "animate-spin" : ""} />Bijwerken</Button>} />

    <section className="grid gap-3 sm:grid-cols-3" aria-label="Resultaatsamenvatting">
      <Card><CardContent className="p-4"><p className="text-2xl font-semibold">{completed.length}</p><p className="text-xs text-muted-foreground">bewezen resultaten</p></CardContent></Card>
      <Card><CardContent className="p-4"><p className="text-2xl font-semibold">{released}</p><p className="text-xs text-muted-foreground">uitgebracht</p></CardContent></Card>
      <Card><CardContent className="p-4"><p className="text-2xl font-semibold">{awaitingVerification.length}</p><p className="text-xs text-muted-foreground">wachten op verificatie</p></CardContent></Card>
    </section>

    {loading ? <Card className="border-dashed"><CardContent className="flex items-center gap-2 p-5 text-sm text-muted-foreground"><Loader2 size={16} className="animate-spin" />Resultaten laden…</CardContent></Card> : null}
    {error ? <Card className="border-destructive/40"><CardContent className="p-5"><p className="font-semibold text-destructive">Resultaten tijdelijk niet beschikbaar</p><p className="mt-1 text-sm text-muted-foreground">{error}</p><Button className="mt-3" size="sm" variant="outline" onClick={() => void load()}>Opnieuw proberen</Button></CardContent></Card> : null}

    {!loading && !error && awaitingVerification.length ? <Card className="border-primary/30"><CardHeader><CardTitle className="flex items-center gap-2 text-base"><GitPullRequest size={17} />Nog niet bewezen als resultaat</CardTitle><CardDescription>Gemergde wijzigingen blijven buiten de resultaatlijst totdat het vereiste verificatiebewijs beschikbaar is.</CardDescription></CardHeader><CardContent className="grid gap-2 md:grid-cols-2">{awaitingVerification.slice(0, 6).map((delivery) => <button key={delivery.id} type="button" onClick={() => navigate(`/projects/${projectId}/initiatives/${delivery.id}`)} className="flex w-full items-center justify-between gap-3 rounded-lg border p-3 text-left transition hover:border-primary/40"><span className="min-w-0"><span className="block truncate font-semibold">{delivery.title}</span><span className="mt-1 block text-xs text-muted-foreground">Merge voltooid · verificatie ontbreekt</span></span><ArrowRight size={14} /></button>)}</CardContent></Card> : null}

    {!loading && !error && completed.length === 0 ? <Card className="border-dashed"><CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between"><div><CardTitle className="text-base">Nog geen bewezen resultaat</CardTitle><CardDescription className="mt-1">Zodra implementatie én verificatie voldoende bewezen zijn, verschijnt het werk hier.</CardDescription></div><Button onClick={() => navigate(`/projects/${projectId}/workspace`)}>Opdracht geven <ArrowRight size={15} /></Button></CardContent></Card> : null}

    <section className="space-y-3" aria-label="Geverifieerde resultaten">
      {completed.map((delivery) => {
        const presentation = getDeliveryUserPresentation(delivery);
        const currentResults = getCurrentValidationResults(delivery.spec);
        const passed = currentResults?.filter((item) => item.status === "passed").length;
        const stages = [
          ["Validated", Boolean(passed)],
          ["Merged", Boolean(delivery.spec.pullRequest?.mergeCommitSha)],
          ["Deployed", delivery.spec.status === "released"],
          ["Verified", delivery.spec.status === "verified" || delivery.spec.status === "released"],
        ] as const;
        return <Card key={delivery.id} className="overflow-hidden"><CardContent className="p-5"><div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><Badge className="gap-1"><CheckCircle2 size={13} />{presentation.label}</Badge>{delivery.spec.pullRequest?.number ? <Badge variant="outline">PR #{delivery.spec.pullRequest.number}</Badge> : null}</div><h2 className="mt-3 text-xl font-semibold">{delivery.title}</h2><p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">{delivery.spec.desiredOutcome || delivery.intent}</p><div className="mt-4 flex flex-wrap gap-2">{stages.map(([label, done]) => <Badge key={label} variant={done ? "secondary" : "outline"}>{done ? "✓ " : "○ "}{label}</Badge>)}</div><p className="mt-3 text-xs text-muted-foreground">{passed === undefined ? "Controles op huidige wijziging: onbekend" : `${passed} geslaagde controles op huidige wijziging`}{delivery.spec.changedFiles.length ? ` · ${delivery.spec.changedFiles.length} gewijzigde bestanden` : ""}</p></div><Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/initiatives/${delivery.id}`)}>Bewijs bekijken <ArrowRight size={14} /></Button></div></CardContent></Card>;
      })}
    </section>

    {completed.length && projectBrainClientMode === "real" ? <details className="rounded-xl border bg-card"><summary className="cursor-pointer list-none p-4 text-sm font-medium">Evidence graph en technische resultaatdekking</summary><div className="border-t p-4"><EvidenceGraphSummary projectId={projectId} /><p className="mt-3 text-xs text-muted-foreground">Over alle bewezen resultaten zijn {verified} items geverifieerd en {totalChecks} checks als geslaagd geregistreerd.</p></div></details> : null}
  </div>;
};

export default ProjectResults;
