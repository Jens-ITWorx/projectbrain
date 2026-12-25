"use client";

import React from "react";
import { Link, useParams } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle, Badge, Button } from "@/components/ui";
import { PageHeader } from "@/components/ui/PageHeader";
import { ProjectRouteFallback } from "@/shared/components/ProjectRouteFallback";
import { useProject } from "@/shared/contexts/ProjectContext";
import { compareSnapshotsMock, createSnapshotMock } from "@/shared/lib/projectbrainActions";
import type { CompareSnapshotsResponse } from "@/shared/api/types";
import { FilePlus, ShieldCheck } from "lucide-react";
import { showError, showSuccess } from "@/utils/toast";

const Snapshots = () => {
  const { projectId } = useParams();
  const { projects, snapshots, checks, relationships } = useProject();
  const project = projects.find((item) => item.id === projectId);
  const [comparisonResult, setComparisonResult] = React.useState<CompareSnapshotsResponse | null>(null);
  const [comparisonPair, setComparisonPair] = React.useState<{ leftId: string; rightId: string } | null>(null);

  if (!project) return <ProjectRouteFallback projectId={projectId} />;

  const projectSnapshots = snapshots.filter((snapshot) => snapshot.projectId === project.id);
  const projectChecks = checks.filter((entry) => entry.projectId === project.id);

  const createSnapshot = () => {
    const result = createSnapshotMock({
      projectId: project.id,
      summary: `Handmatige werkruimtemomentopname van ${new Date().toLocaleString()}`,
      itemsAdded: projectChecks.map((entry) => entry.id),
      keyRisks: projectChecks
        .filter((entry) => entry.status === "open")
        .map((entry) => entry.title),
    });

    if (result.success) {
      showSuccess(result.message || "Momentopname gemaakt.");
      setComparisonResult(null);
      setComparisonPair(null);
      return;
    }

    showError(result.message || "Momentopname maken mislukt.");
  };

  const compareSnapshot = (snapshotId: string) => {
    const target = projectSnapshots.find((snapshot) => snapshot.id !== snapshotId);
    if (!target) {
      showError("Je hebt minstens twee momentopnamen nodig om te vergelijken.");
      return;
    }

    const result = compareSnapshotsMock({
      projectId: project.id,
      leftSnapshotId: snapshotId,
      rightSnapshotId: target.id,
      idempotencyKey: `compare-${project.id}-${snapshotId}-${target.id}`,
    });

    if (result.success && result.data) {
      setComparisonResult(result.data);
      setComparisonPair({ leftId: snapshotId, rightId: target.id });
      showSuccess(result.message || "Vergelijking van momentopnamen voorbereid.");
      return;
    }

    showError(result.message || "Vergelijking van momentopnamen mislukt.");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Momentopnamen"
        subtitle="Uitvoeringscontrolepunten met vergelijkings- en trendcontext."
        actions={
          <Button variant="outline" size="sm" onClick={createSnapshot}>
            <FilePlus size={14} className="mr-2" />
            Momentopname maken
          </Button>
        }
      />

      {comparisonResult && comparisonPair && (
        <Card className="p-3">
          <p className="text-sm font-semibold">Laatste vergelijking</p>
          <p className="text-xs text-muted-foreground mt-1">
            {comparisonPair.leftId} tegenover {comparisonPair.rightId}
          </p>
          <p className="text-xs text-muted-foreground mt-2">
            Toegevoegd: {comparisonResult.added.length} · Verwijderd: {comparisonResult.removed.length} · Conflicten: {comparisonResult.conflictCount}
          </p>
        </Card>
      )}

      <div className="grid gap-4">
        {projectSnapshots.map((snapshot) => (
          <Card key={snapshot.id} className="p-3">
            <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">{snapshot.id}</p>
                <p className="text-xs text-muted-foreground">
                  Bron: {snapshot.sourceRun} · Tijdstip: {new Date(snapshot.timestamp).toLocaleString()}
                </p>
                <p className="text-xs text-muted-foreground mt-1">{snapshot.summary}</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="outline">Toegevoegd {snapshot.itemsAdded.length}</Badge>
                <Badge variant="outline">Verwijderd {snapshot.itemsRemoved.length}</Badge>
                <Button asChild variant="outline" size="sm">
                  <Link to={`/projects/${project.id}/snapshots/${snapshot.id}`}>Open</Link>
                </Button>
              </div>
            </div>
            <div className="mt-3 text-xs text-muted-foreground">
              Risico's: {snapshot.keyRisks.length} · Secties: {snapshot.diffs.length} · Conflicten: {relationships.length} · Controles: {checks.length}
            </div>
            <div className="mt-3 flex gap-2">
              <Button size="sm" variant="outline" onClick={() => compareSnapshot(snapshot.id)}>
                <ShieldCheck size={14} className="mr-2" />
                Gebruiken om te vergelijken
              </Button>
            </div>
          </Card>
        ))}

        {projectSnapshots.length === 0 && (
          <Card className="p-6">
            <CardHeader className="pb-2">
              <CardTitle>Nog geen momentopnamen</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <p className="text-sm text-muted-foreground">
                Maak een momentopname na controles, builds of beoordelingssessies om vergelijkingen en trends te ontgrendelen.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={createSnapshot}>
                  Nu maken vanuit werkruimte
                </Button>
                <Button variant="outline" size="sm" asChild>
                  <Link to={`/projects/${project.id}/checks?pipeline=architecture-first`}>Eerst controles uitvoeren</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
};

export default Snapshots;
