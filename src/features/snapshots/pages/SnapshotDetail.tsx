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
      showError(response.message || "Snapshot compare failed.");
    }
  }, [project, snapshot, comparedSnapshot, compareId]);

  if (!project) return <ProjectRouteFallback projectId={projectId} />;
  if (!snapshot) return <div>Snapshot not found</div>;

  const projectFeaturesCount = project.featureGroups.reduce((acc, group) => acc + group.features.length, 0);
  const summaryLine = `Project snapshot of ${project.name} (${projectFeaturesCount} features, ${project.memoryRules.length} rules)`;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Snapshot ${snapshot.id}`}
        subtitle="Compare and verify delta context with other checkpoints."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Snapshot context</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>Source run: {snapshot.sourceRun}</p>
          <p>Timestamp: {new Date(snapshot.timestamp).toLocaleString()}</p>
          <p>Project summary: {summaryLine}</p>
          <p>Added items: {snapshot.itemsAdded.length}</p>
          <p>Removed items: {snapshot.itemsRemoved.length}</p>
          <p>Key risks: {snapshot.keyRisks.length}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Compare checkpoint</CardTitle>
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
                Compare with {candidate.id}
              </Button>
            ))}
            {!compareCandidates.length && <p className="text-xs text-muted-foreground">No other snapshots to compare.</p>}
          </div>
          {comparisonResult ? (
            <p className="text-xs text-muted-foreground">
              Comparison from action layer: +{comparisonResult.added.length} added, -{comparisonResult.removed.length} removed,
              section count {comparisonResult.sectionCount}, conflicts {comparisonResult.conflictCount}.
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">Select a snapshot to run a live comparison action.</p>
          )}
          <div className="grid gap-3 md:grid-cols-2">
            <Card className="p-3">
              <p className="font-semibold text-sm">Current added / removed</p>
              <ul className="text-xs text-muted-foreground pl-4 list-disc space-y-1 mt-1">
                <li>Added: {snapshot.itemsAdded.join(", ") || "none"}</li>
                <li>Removed: {snapshot.itemsRemoved.join(", ") || "none"}</li>
              </ul>
            </Card>
            <Card className="p-3">
              <p className="font-semibold text-sm">Compared snapshot</p>
              {comparedSnapshot ? (
                <>
                  <p className="text-xs text-muted-foreground">Source: {comparedSnapshot.sourceRun}</p>
                  <p className="text-xs text-muted-foreground">Risk count: {comparedSnapshot.keyRisks.length}</p>
                </>
              ) : (
                <p className="text-xs text-muted-foreground">Pick one snapshot for compare.</p>
              )}
            </Card>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Diffs</CardTitle>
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
              <p className="text-xs text-muted-foreground">Reason: {diff.reason}</p>
            </Card>
          ))}
          {snapshot.diffs.length === 0 && <p className="text-sm text-muted-foreground">No diffs for this snapshot.</p>}
          {comparedSnapshot && comparisonResult && (
            <div className="p-3 rounded-md border bg-muted/20 text-xs text-muted-foreground">
              <div className="font-semibold flex items-center gap-2">
                <ArrowRight size={14} /> Comparison result
              </div>
              <p className="mt-2">
                Compared {comparisonResult.leftSnapshotId} against {comparisonResult.rightSnapshotId}. Counts now come from the
                action response payload.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" asChild>
          <Link to={`/projects/${project.id}/snapshots`}>Back to snapshots</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link to={`/projects/${project.id}/insights`}>Open Insights</Link>
        </Button>
      </div>
    </div>
  );
};

export default SnapshotDetail;
