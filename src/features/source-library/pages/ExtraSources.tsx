"use client";

import { getUserFacingError } from "@/shared/lib/userFacingError";
import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowRight, CheckCircle2, FileText, GitBranch, Loader2, RefreshCw } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { PageHeader } from "@/components/ui/PageHeader";
import { ProjectRouteFallback } from "@/shared/components/ProjectRouteFallback";
import { useProject } from "@/shared/contexts/ProjectContext";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { realClient } from "@/shared/api/realClient";
import { showError, showSuccess } from "@/utils/toast";

const ExtraSources = () => {
  const { projectId } = useParams();
  const { findProjectById, reloadProjectData } = useProject();
  const project = projectId ? findProjectById(projectId) : undefined;
  const [syncing, setSyncing] = useState(false);

  const sources = useMemo(() => project?.sourceLibrary ?? [], [project]);
  const repositorySources = sources.filter((source) => source.inputMode === "git" && source.status !== "archived");
  const extraSources = sources.filter((source) => source.inputMode !== "git" && source.status !== "archived");
  const lastGitSync = repositorySources.map((source) => source.lastSyncedAt).filter(Boolean).sort().at(-1);

  if (!project || !projectId) return <ProjectRouteFallback projectId={projectId} />;

  const syncRepository = async () => {
    if (projectBrainClientMode !== "real") return;
    setSyncing(true);
    try {
      const result = (await realClient.projects.syncGitSources(projectId)).data;
      await reloadProjectData();
      showSuccess(`Projectcode bijgewerkt: ${result.created} nieuwe en ${result.updated} gewijzigde bronnen.`);
      if (result.errors.length) showError(`${result.errors.length} ${result.errors.length === 1 ? "repository" : "repository's"} konden niet volledig worden gelezen.`);
    } catch (cause) {
      showError(getUserFacingError(cause, "De projectcode kon niet opnieuw worden ingelezen."));
    } finally { setSyncing(false); }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Extra bronnen"
        subtitle="De gekoppelde repository is automatisch de primaire technische bron. Voeg hier alleen materiaal toe dat niet al in de projectcode staat, zoals requirements, notities, ontwerpen of externe referenties."
      />

      <Card>
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="text-muted-foreground"><GitBranch size={19} /></span>
            <div>
              <p className="font-semibold">Projectcode is bronmateriaal</p>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
                {repositorySources.length
                  ? `${repositorySources.length} repositorybron(nen) zijn beschikbaar${lastGitSync ? ` · laatst bijgewerkt ${new Date(lastGitSync).toLocaleString("nl-BE")}` : ""}. Je hoeft geen aparte repository-intake of bronstap uit te voeren.`
                  : "Er zijn nog geen gesynchroniseerde repositorybronnen zichtbaar. Als dit project een repository heeft, kan ProjectBrain die hieronder opnieuw inlezen."}
              </p>
            </div>
          </div>
          {projectBrainClientMode === "real" ? <Button variant="outline" onClick={() => void syncRepository()} disabled={syncing}>{syncing ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}Projectcode bijwerken</Button> : null}
        </CardContent>
      </Card>

      <section className="grid gap-3 sm:grid-cols-3" aria-label="Bronstatus">
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Repositorybronnen</p><p className="mt-1 text-2xl font-semibold">{repositorySources.length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Extra bronnen</p><p className="mt-1 text-2xl font-semibold">{extraSources.length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Bronbasis</p><p className="mt-1 flex items-center gap-2 font-semibold">{repositorySources.length ? <CheckCircle2 size={16} className="text-info" /> : null}{repositorySources.length ? "Repository beschikbaar" : extraSources.length ? "Extra materiaal beschikbaar" : "Nog leeg"}</p></CardContent></Card>
      </section>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><FileText size={18} />Aanvullend materiaal</CardTitle><CardDescription>Dit materiaal is optioneel. ProjectBrain hoort een gekoppelde repository nooit te blokkeren omdat hier niets handmatig is toegevoegd.</CardDescription></CardHeader>
        <CardContent className="space-y-2">
          {extraSources.length ? extraSources.slice(0, 12).map((source) => <div key={source.id} className="pb-tile p-3"><div className="flex items-center justify-between gap-2"><p className="font-semibold">{source.title}</p><Badge variant="outline">{source.kind}</Badge></div><p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{source.summary}</p></div>) : <div className="rounded-lg border border-dashed p-5"><p className="font-semibold">Geen extra materiaal nodig</p><p className="mt-1 text-sm text-muted-foreground">Als de repository voldoende context bevat, kan ProjectBrain gewoon verder. Voeg alleen bronnen toe wanneer ze informatie bevatten die niet in de code of repositorydocumentatie staat.</p></div>}
        </CardContent>
      </Card>

      <Card className="border-dashed">
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div><p className="font-semibold">Technische bronbibliotheek</p><p className="mt-1 text-sm text-muted-foreground">De bestaande uitgebreide bronmodule blijft beschikbaar voor lokale uploads, assetextractie, reviewrouting en diagnose.</p></div>
          <Button asChild variant="outline"><Link to={`/projects/${projectId}/source-library-technical`}>Technische bronweergave <ArrowRight size={14} /></Link></Button>
        </CardContent>
      </Card>
    </div>
  );
};

export default ExtraSources;
