"use client";

import { getUserFacingError } from "@/shared/lib/userFacingError";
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
    catch (cause) { setError(getUserFacingError(cause, "De resultaten konden niet worden geladen.")); }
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
    <PageHeader kicker={project.name} title="Resultaten" subtitle="Wat ProjectBrain daadwerkelijk heeft opgeleverd. Bewijsdetails openen per resultaat." actions={<Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}><RotateCw size={14} className={loading ? "animate-spin" : ""} />Bijwerken</Button>} />

    <section className="grid grid-cols-3 divide-x border-y" aria-label="Resultaatsamenvatting">
      {([[completed.length, "bewezen resultaten", completed.length ? "text-info" : "text-foreground"], [released, "uitgebracht", "text-foreground"], [awaitingVerification.length, "wachten op verificatie", "text-foreground"]] as const).map(([value, label, tone]) => <div key={label} className="px-4 py-4 first:pl-0"><p className={`pb-num text-[28px] font-light leading-none ${loading || error ? "text-muted-foreground" : tone}`}>{loading ? "–" : error ? "?" : value}</p><p className="pb-label mt-2">{label}</p></div>)}
    </section>

    {loading ? <Card className="border-dashed"><CardContent className="flex items-center gap-2 p-5 text-sm text-muted-foreground"><Loader2 size={16} className="animate-spin" />Resultaten laden…</CardContent></Card> : null}
    {error ? <Card className="border-destructive/40"><CardContent className="p-5"><p className="font-semibold text-destructive">Resultaten tijdelijk niet beschikbaar</p><p className="mt-1 text-sm text-muted-foreground">{error}</p><Button className="mt-3" size="sm" variant="outline" onClick={() => void load()}>Opnieuw proberen</Button></CardContent></Card> : null}

    {!loading && !error && awaitingVerification.length ? <Card><CardHeader><CardTitle className="flex items-center gap-2 text-base"><GitPullRequest size={17} />Nog niet bewezen als resultaat</CardTitle><CardDescription>Gemergde wijzigingen blijven buiten de resultaatlijst totdat het vereiste verificatiebewijs beschikbaar is.</CardDescription></CardHeader><CardContent className="grid gap-2 md:grid-cols-2">{awaitingVerification.slice(0, 6).map((delivery) => <button key={delivery.id} type="button" onClick={() => navigate(`/projects/${projectId}/initiatives/${delivery.id}`)} className="flex w-full items-center justify-between gap-3 rounded-lg border p-3 text-left transition hover:border-primary/40"><span className="min-w-0"><span className="block truncate font-semibold">{delivery.title}</span><span className="mt-1 block text-xs text-muted-foreground">Gemerged, het bewijs ontbreekt nog</span></span><ArrowRight size={14} /></button>)}</CardContent></Card> : null}

    {!loading && !error && completed.length === 0 ? <Card className="border-dashed"><CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between"><div><CardTitle className="text-base">Nog geen bewezen resultaat</CardTitle><CardDescription className="mt-1">Zodra implementatie én verificatie voldoende bewezen zijn, verschijnt het werk hier.</CardDescription></div><Button onClick={() => navigate(`/projects/${projectId}/workspace`)}>Opdracht geven <ArrowRight size={15} /></Button></CardContent></Card> : null}

    <section className="border-t border-border/70" aria-label="Geverifieerde resultaten">
      {completed.map((delivery) => {
        const presentation = getDeliveryUserPresentation(delivery);
        const currentResults = getCurrentValidationResults(delivery.spec);
        const passed = currentResults?.filter((item) => item.status === "passed").length;
        const stages = [
          ["Gevalideerd", Boolean(passed)],
          ["Samengevoegd", Boolean(delivery.spec.pullRequest?.mergeCommitSha)],
          ["Uitgerold", delivery.spec.status === "released"],
          ["Geverifieerd", delivery.spec.status === "verified" || delivery.spec.status === "released"],
        ] as const;
        return <article key={delivery.id} className="pb-row grid gap-4 border-b border-border/70 px-1 py-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start"><div className="min-w-0"><p className="flex flex-wrap items-center gap-2 text-xs text-info"><CheckCircle2 size={13} />{presentation.label}{delivery.spec.pullRequest?.number ? <span className="pb-num text-muted-foreground">· PR #{delivery.spec.pullRequest.number}</span> : null}</p><h2 className="mt-2 text-lg font-semibold tracking-[-0.018em]">{delivery.title}</h2><p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">{delivery.spec.desiredOutcome || delivery.intent}</p><ol className="mt-4 flex flex-wrap items-center gap-x-1 gap-y-2" aria-label="Bewijsketen">{stages.map(([label, done], index) => <li key={label} className="flex items-center gap-1"><span className={`flex items-center gap-1.5 text-xs ${done ? "text-foreground" : "text-muted-foreground"}`}><span className={`h-1.5 w-1.5 rounded-full ${done ? "bg-info" : "border border-muted-foreground/60"}`} aria-hidden="true" />{label}<span className="sr-only">{done ? ": aanwezig" : ": ontbreekt"}</span></span>{index < stages.length - 1 ? <span className={`mx-1 h-px w-5 ${done && stages[index + 1][1] ? "bg-info/60" : "bg-border"}`} aria-hidden="true" /> : null}</li>)}</ol><p className="pb-quiet pb-num mt-3 text-xs text-muted-foreground">{passed === undefined ? "Controles op huidige wijziging: onbekend" : `${passed} geslaagde controles op huidige wijziging`}{delivery.spec.changedFiles.length ? ` · ${delivery.spec.changedFiles.length} gewijzigde bestanden` : ""}</p></div><Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/initiatives/${delivery.id}`)}>Bewijs bekijken <ArrowRight size={14} /></Button></article>;
      })}
    </section>

    {completed.length && projectBrainClientMode === "real" ? <details className="border-y border-border/70"><summary className="cursor-pointer list-none px-1 py-3 text-sm">Bewijsketen en technische dekking</summary><div className="border-t p-4"><EvidenceGraphSummary projectId={projectId} /><p className="mt-3 text-xs text-muted-foreground">Over alle bewezen resultaten zijn {verified} items geverifieerd en {totalChecks} checks als geslaagd geregistreerd.</p></div></details> : null}
  </div>;
};

export default ProjectResults;
