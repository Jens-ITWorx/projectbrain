"use client";

import React from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Button,
} from "@/components/ui";
import { PageHeader } from "@/components/ui/PageHeader";
import { ProjectRouteFallback } from "@/shared/components/ProjectRouteFallback";
import { useProject } from "@/shared/contexts/ProjectContext";
import { ArrowLeftRight, ArrowRight } from "lucide-react";
import { compareSnapshotsMock } from "@/shared/lib/projectbrainActions";
import type { CompareSnapshotsResponse } from "@/shared/api/types";
import { showError } from "@/utils/toast";

const SnapshotDetail = () => {
  const { projectId, snapshotId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { projects, activeProjectId, snapshots } = useProject();
  const compareId = searchParams.get("compareTo");
  const project = projects.find((item) => item.id === projectId) ||
    projects.find((item) => item.id === activeProjectId);
  const snapshot = snapshots.find((item) => item.id === snapshotId);
  const compareCandidates = project ? snapshots.filter((item) => item.projectId === project.id && item.id !== snapshotId) : [];
  const comparedSnapshot = compareId ? snapshots.find((item) => item.id === compareId) : undefined;
  const [comparisonResult, setComparisonResult] = React.useState<CompareSnapshotsResponse | null>(null);

  React.useEffect(() => {
    if (!project || !snapshot || !compareId || !comparedSnapshot) {
      setComparisonResult(null);
      return;
    }

    const response = compareSnapshotsMock({
      projectId: project.id,
      leftSnapshotId: snapshot.id,
      rightSnapshotId: comparedSnapshot.id,
      idempotencyKey: `compare-${project.id}-${snapshot.id}-${comparedSnapshot.id}`,
    });

    if (response.success && response.data) {
      setComparisonResult(response.data);
    } else {
      setComparisonResult(null);
      showError(response.message || "Momentopnamen vergelijken is mislukt.");
    }
  }, [project, snapshot, comparedSnapshot, compareId]);

  if (!project) return <ProjectRouteFallback projectId={projectId} />;
  if (!snapshot) return <div>Momentopname niet gevonden</div>;

  const projectFeaturesCount = project.featureGroups.reduce((acc, group) => acc + group.features.length, 0);
  const summaryLine = `Projectmomentopname van ${project.name} (${projectFeaturesCount} functies, ${project.memoryRules.length} regels)`;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Snapshot ${snapshot.id}`}
        subtitle="Vergelijk en controleer deltacontext met andere controlepunten."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Context van de momentopname</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>Bronuitvoering: {snapshot.sourceRun}</p>
          <p>Tijdstip: {new Date(snapshot.timestamp).toLocaleString()}</p>
          <p>Projectsamenvatting: {summaryLine}</p>
          <p>Toegevoegde items: {snapshot.itemsAdded.length}</p>
          <p>Verwijderde items: {snapshot.itemsRemoved.length}</p>
          <p>Belangrijkste risico's: {snapshot.keyRisks.length}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Controlepunt vergelijken</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2 items-center">
            {compareCandidates.map((candidate) => (
              <Button
                key={candidate.id}
                variant={candidate.id === compareId ? "default" : "outline"}
                size="sm"
                onClick={() =>
                  setSearchParams((state) => {
                    if (state.has("compareTo") && state.get("compareTo") === candidate.id) {
                      state.delete("compareTo");
                    } else {
                      state.set("compareTo", candidate.id);
                    }
                    return state;
                  })
                }
              >
                Vergelijken met {candidate.id}
              </Button>
            ))}
            {!compareCandidates.length && <p className="text-xs text-muted-foreground">Geen andere momentopnamen om mee te vergelijken.</p>}
          </div>
          {comparisonResult ? (
            <p className="text-xs text-muted-foreground">
              Vergelijking uit de actielaag: +{comparisonResult.added.length} toegevoegd, -{comparisonResult.removed.length} verwijderd, aantal secties {comparisonResult.sectionCount}, conflicten {comparisonResult.conflictCount}.
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">Kies een momentopname om een live vergelijking uit te voeren.</p>
          )}
          <div className="grid gap-3 md:grid-cols-2">
            <Card className="p-3">
              <p className="font-semibold text-sm">Huidig toegevoegd / verwijderd</p>
              <ul className="text-xs text-muted-foreground pl-4 list-disc space-y-1 mt-1">
                <li>Toegevoegd: {snapshot.itemsAdded.join(", ") || "none"}</li>
                <li>Verwijderd: {snapshot.itemsRemoved.join(", ") || "none"}</li>
              </ul>
            </Card>
            <Card className="p-3">
              <p className="font-semibold text-sm">Vergeleken momentopname</p>
              {comparedSnapshot ? (
                <>
                  <p className="text-xs text-muted-foreground">Bron: {comparedSnapshot.sourceRun}</p>
                  <p className="text-xs text-muted-foreground">Aantal risico's: {comparedSnapshot.keyRisks.length}</p>
                </>
              ) : (
                <p className="text-xs text-muted-foreground">Kies één momentopname om te vergelijken.</p>
              )}
            </Card>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Verschillen</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {snapshot.diffs.map((diff) => (
            <Card key={`${diff.section}-${diff.before}`} className="p-3">
              <div className="flex items-center gap-2 text-xs">
                <ArrowLeftRight size={14} />
                <p className="font-semibold">{diff.section}</p>
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                {`${diff.before} -> ${diff.after}`}
              </p>
              <p className="text-xs text-muted-foreground">Reden: {diff.reason}</p>
            </Card>
          ))}
          {snapshot.diffs.length === 0 && <p className="text-sm text-muted-foreground">Geen verschillen voor deze momentopname.</p>}
          {comparedSnapshot && comparisonResult && (
            <div className="pb-tile p-3 text-xs text-muted-foreground">
              <div className="font-semibold flex items-center gap-2">
                <ArrowRight size={14} /> Vergelijkingsresultaat
              </div>
              <p className="mt-2">
                Vergeleken {comparisonResult.leftSnapshotId} met {comparisonResult.rightSnapshotId}. De aantallen komen nu uit de respons van de actie.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" asChild>
          <Link to={`/projects/${project.id}/snapshots`}>Terug naar momentopnamen</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link to={`/projects/${project.id}/insights`}>Inzichten openen</Link>
        </Button>
      </div>
    </div>
  );
};

export default SnapshotDetail;
