"use client";

import React from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui";
import { Button } from "@/components/ui";
import { StatusBadge, ConfidenceBadge } from "@/components/ui";
import { EvidenceList } from "@/components/ui/EvidenceList";
import { useProject } from "@/shared/contexts/ProjectContext";
import { Bug, CheckSquare, MessageSquare, Link2, Brain, GitBranch, ShieldAlert, RefreshCw, BrainCircuit } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { useFeatureEvidenceData, useProjectFeatureDetailData } from "@/shared/hooks/useProjectData";

type TrustPayload = {
  source: string;
  confidence: number;
  evidence: Array<{ id: string; type: string; refId: string; label: string }>;
  lastChecked: string;
  approvalState: string;
};

const TrustPanel = ({ trust, title }: { title: string; trust: TrustPayload }) => (
  <Card className="p-3">
    <p className="text-sm font-semibold mb-2">{title} trust</p>
    <div className="text-xs text-muted-foreground space-y-1">
      <p>Source: <span className="text-foreground">{trust.source}</span></p>
      <p>Confidence: <span className="text-foreground">{trust.confidence}%</span></p>
      <p>Evidence count: <span className="text-foreground">{trust.evidence.length}</span></p>
      <p>Last checked: <span className="text-foreground">{new Date(trust.lastChecked).toLocaleString()}</span></p>
      <p>Approval state: <span className="text-foreground">{trust.approvalState}</span></p>
    </div>
  </Card>
);

const FeatureDetail = () => {
  const { projectId, featureId } = useParams();
  const navigate = useNavigate();
  const { projects, relationships, snapshots, checks, evidence, contextPacks } = useProject();
  const project = projects.find((p) => p.id === projectId);
  const featureResource = useProjectFeatureDetailData(projectId, featureId);
  const evidenceResource = useFeatureEvidenceData(projectId, featureId);
  const fallbackFeature = project?.featureGroups.flatMap((g) => g.features).find((f) => f.id === featureId);
  const feature = featureResource.data ?? fallbackFeature;
  const centralEvidence = evidenceResource.data ?? evidence;
  const featureEvidence = centralEvidence.filter((entry) =>
    entry.linkedEntity.id === feature?.id ||
    entry.featureIds?.includes(feature?.id ?? "") ||
    entry.trustEvidence?.some((ref) => ref.refId === feature?.id),
  );

  if (!project || !feature) return <div className="text-center py-20">Feature not found</div>;

  const featureRelationships = relationships.filter(
    (relationship) => relationship.from === feature.id || relationship.to === feature.id,
  );
  const activePack = contextPacks.find((pack) => pack.id === project.activeContextPackId);
  const includedInActivePack = Boolean(activePack?.featureIds?.includes(feature.id));
  const includedChecks = checks.filter((check) => check.linkedFeatureIds?.includes(feature.id));
  const historySnapshots = snapshots.filter(
    (snapshot) => snapshot.itemsAdded.includes(feature.id) || snapshot.itemsRemoved.includes(feature.id),
  );
  const featureTrust: TrustPayload = {
    source: feature.trust.source,
    confidence: feature.trust.confidence,
    evidence: feature.trust.evidence ?? [],
    lastChecked: feature.trust.lastChecked,
    approvalState: feature.trust.approvalState,
  };

  return (
    <div className="space-y-8">
      <div>
        <Button variant="outline" size="sm" className="mb-4 gap-2" onClick={() => navigate(`/projects/${project.id}/features`)}>
          <Link2 size={14} /> Back to Feature Map
        </Button>
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl font-bold">{feature.name}</CardTitle>
            <CardDescription className="text-muted-foreground">{feature.description}</CardDescription>
          </CardHeader>
          <CardContent className="p-6">
            <div className="flex flex-wrap items-center gap-3">
              <StatusBadge status={feature.status} />
              <ConfidenceBadge confidence={feature.confidence} />
              <Button
                size="sm"
                className="gap-2"
                onClick={() => navigate(`/projects/${project.id}/context-packs?source=feature&featureId=${feature.id}`)}
              >
                <Brain size={14} /> Generate Context Pack
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="gap-2"
                onClick={() => navigate(`/projects/${project.id}/brainstorm?scope=feature&mode=implementation&targetEntityType=feature&targetEntityId=${feature.id}&title=${encodeURIComponent(feature.name)}&prompt=${encodeURIComponent(feature.description)}`)}
              >
                <BrainCircuit size={14} /> Brainstorm feature
              </Button>
              <Badge variant={includedInActivePack ? "default" : "secondary"}>
                {includedInActivePack ? "Included in active context pack" : "Not in active context pack"}
              </Badge>
              <Button
                size="sm"
                variant="outline"
                onClick={() => navigate(`/projects/${project.id}/checks`)}
              >
                <ShieldAlert size={14} /> Open checks
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="border-dashed">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
          <div>
            <p className="font-medium">Feature detail data source</p>
            <p className="text-muted-foreground">
              {projectBrainClientMode === "real"
                ? "Live data mode reads the feature and evidence from the backend."
                : "Local data mode reads the local feature map and evidence fixtures."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={projectBrainClientMode === "real" ? "default" : "secondary"}>
              {projectBrainClientMode === "real" ? "Live data" : "Local data"}
            </Badge>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                featureResource.reload();
                evidenceResource.reload();
              }}
            >
              <RefreshCw size={14} className="mr-2" /> Reload detail
            </Button>
          </div>
          {(featureResource.error || evidenceResource.error) && (
            <p className="basis-full text-xs text-destructive">
              Feature detail read failed: {(featureResource.error ?? evidenceResource.error)?.message}
            </p>
          )}
        </CardContent>
      </Card>

      <Tabs defaultValue="overview" className="w-full">
        <TabsList className="grid w-full md:grid-cols-6">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="evidence">Evidence</TabsTrigger>
          <TabsTrigger value="analysis">AI Analysis</TabsTrigger>
          <TabsTrigger value="linked">Linked Work</TabsTrigger>
          <TabsTrigger value="relationships">Relationships</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Feature dossier</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground space-y-2">
                <p>Feature status: {feature.status}</p>
                <p>Health score: {feature.health}</p>
                <p>Linked bugs: {feature.bugs.length}</p>
                <p>Linked tasks: {feature.tasks.length}</p>
                <p>Linked decisions: {feature.decisions.length}</p>
                <p>Evidence artifacts: {feature.codeEvidence.length + featureEvidence.length}</p>
                <p>Active context pack: {activePack?.title ?? "none"}</p>
                <p>
                  Checks linked to this feature: {includedChecks.length}
                </p>
              </CardContent>
            </Card>
            <TrustPanel title="Feature" trust={featureTrust} />
          </div>
        </TabsContent>

        <TabsContent value="evidence" className="space-y-4">
          <EvidenceList items={feature.codeEvidence} />
          <div className="grid gap-3">
            {featureEvidence.length === 0 ? (
              <Card className="p-3">
                <p className="text-sm text-muted-foreground">No central evidence artifacts linked yet.</p>
              </Card>
            ) : (
              featureEvidence.map((entry) => (
                <Card key={entry.id} className="p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold">{entry.linkedEntity.label}</p>
                    <Badge variant="outline">{entry.type}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">{entry.reason}</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Source: {entry.source} • Confidence: {entry.confidence}%
                  </p>
                  {entry.route && <Link className="text-xs underline" to={entry.route}>Open target</Link>}
                </Card>
              ))
            )}
          </div>
          <TrustPanel title="Evidence index" trust={featureTrust} />
        </TabsContent>

        <TabsContent value="analysis" className="space-y-4">
          <div className="grid gap-4">
            {feature.aiSuggestions.length === 0 ? (
              <p className="text-sm text-muted-foreground">No AI findings for this feature yet.</p>
            ) : (
              feature.aiSuggestions.map((suggestion) => (
                <Card key={suggestion.id}>
                  <CardHeader>
                    <CardTitle className="text-base">{suggestion.title}</CardTitle>
                    <CardDescription>{suggestion.type}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <p className="text-sm text-muted-foreground">{suggestion.description}</p>
                    <p className="text-xs text-muted-foreground">File: {suggestion.file}</p>
                    <TrustPanel
                      title="AI suggestion"
                      trust={{
                        source: suggestion.trust?.source ?? "unknown",
                        confidence: suggestion.trust?.confidence ?? featureTrust.confidence,
                        evidence: suggestion.trust?.evidence ?? featureTrust.evidence,
                        lastChecked: suggestion.trust?.lastChecked ?? featureTrust.lastChecked,
                        approvalState: suggestion.trust?.approvalState ?? featureTrust.approvalState,
                      }}
                    />
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => showFeatureCheckLinks(project.id, feature.id, navigate)}
                      >
                        Open related checks
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </TabsContent>

        <TabsContent value="linked" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Linked work items</CardTitle>
              <CardDescription>All linked bugs, tasks and decisions for this feature.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {feature.bugs.map((bug) => (
                <div key={bug.id} className="flex items-center justify-between p-3 rounded-md bg-muted/30">
                  <div className="flex items-center gap-2">
                    <Bug size={14} className="text-destructive" />
                    <span className="text-sm font-medium">{bug.title}</span>
                  </div>
                  <span className="text-xs text-muted-foreground">{bug.status}</span>
                </div>
              ))}
              {feature.tasks.map((task) => (
                <div key={task.id} className="flex items-center justify-between p-3 rounded-md bg-muted/30">
                  <div className="flex items-center gap-2">
                    <CheckSquare size={14} className="text-blue-500" />
                    <span className="text-sm font-medium">{task.title}</span>
                  </div>
                  <span className="text-xs text-muted-foreground">{task.status}</span>
                </div>
              ))}
              {feature.decisions.map((decision) => (
                <div key={decision.id} className="flex items-center justify-between p-3 rounded-md bg-muted/30">
                  <div className="flex items-center gap-2">
                    <MessageSquare size={14} className="text-green-500" />
                    <span className="text-sm font-medium">{decision.title}</span>
                  </div>
                  <span className="text-xs text-muted-foreground">{decision.status}</span>
                </div>
              ))}
              {feature.bugs.length === 0 && feature.tasks.length === 0 && feature.decisions.length === 0 && (
                <p className="text-sm text-muted-foreground">No linked work yet.</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="relationships" className="space-y-4">
          {featureRelationships.length === 0 ? (
            <p className="text-sm text-muted-foreground">No relationships yet.</p>
          ) : (
            featureRelationships.map((relationship) => (
              <Card key={relationship.id}>
                <CardHeader>
                  <CardTitle className="text-base">
                    {`${relationship.from} -> ${relationship.to}`}
                  </CardTitle>
                  <CardDescription>
                    {relationship.type} (strength {relationship.strength}) source {relationship.source}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <p className="text-muted-foreground">{relationship.rationale}</p>
                  <TrustPanel
                    title="Relationship"
                    trust={{
                      source: `relationship:${relationship.source}`,
                      confidence: relationship.confidence * 20,
                      evidence: [{ id: relationship.id, type: "analysis", refId: relationship.id, label: relationship.type }],
                      lastChecked: feature.trust.lastChecked,
                      approvalState: relationship.type === "conflicts_with" ? "rejected" : "approved",
                    }}
                  />
                  <Button asChild variant="outline" size="sm">
                    <Link to={`/projects/${project.id}/relationships`}>View graph context</Link>
                  </Button>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="history" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Build and review history</CardTitle>
              <CardDescription>History and evidence snapshots for feature-linked work.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div>
                <p className="font-semibold">Snapshots</p>
                <ul className="text-muted-foreground mt-2 list-disc pl-6 space-y-1">
                  {historySnapshots.map((snapshot) => (
                    <li key={snapshot.id}>
                      <Link
                        to={`/projects/${project.id}/snapshots/${snapshot.id}`}
                        className="underline underline-offset-4"
                      >
                        {snapshot.id}
                      </Link>{" "}
                      - {snapshot.summary}
                    </li>
                  ))}
                </ul>
                {historySnapshots.length === 0 && <p className="text-muted-foreground">No snapshots linked to this feature yet.</p>}
              </div>
              <div>
                <p className="font-semibold">Checks</p>
                <ul className="text-muted-foreground mt-2 list-disc pl-6 space-y-1">
                  {includedChecks.map((check) => (
                    <li key={check.id}>
                      <span>{check.title}</span> - {check.status} - {check.severity}
                    </li>
                  ))}
                  {includedChecks.length === 0 && <li>No feature checks yet.</li>}
                </ul>
              </div>
              <div>
                <p className="font-semibold">Included in active context pack</p>
                <p className="text-muted-foreground">
                  {includedInActivePack ? "Yes" : "No"}
                </p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

const showFeatureCheckLinks = (projectId: string, featureId: string, navigate: (to: string) => void) => {
  navigate(`/projects/${projectId}/checks?focus=${featureId}`);
};

export default FeatureDetail;
