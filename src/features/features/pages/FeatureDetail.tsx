"use client";

import { valueLabel } from "@/shared/lib/valueLabels";
import React from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { labRoutesAvailable } from "@/shared/lib/labRoutes";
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
    <p className="text-sm font-semibold mb-2">{title} betrouwbaarheid</p>
    <div className="text-xs text-muted-foreground space-y-1">
      <p>Bron: <span className="text-foreground">{trust.source}</span></p>
      <p>Zekerheid: <span className="text-foreground">{trust.confidence}%</span></p>
      <p>Aantal bewijzen: <span className="text-foreground">{trust.evidence.length}</span></p>
      <p>Laatst gecontroleerd: <span className="text-foreground">{new Date(trust.lastChecked).toLocaleString()}</span></p>
      <p>Goedkeuringsstatus: <span className="text-foreground">{valueLabel(trust.approvalState)}</span></p>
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

  if (!project || !feature) return <div className="text-center py-20">Functie niet gevonden</div>;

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
          <Link2 size={14} /> Terug naar Functiekaart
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
                <Brain size={14} /> Contextpakket maken
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="gap-2"
                onClick={() => navigate(`/projects/${project.id}/brainstorm?scope=feature&mode=implementation&targetEntityType=feature&targetEntityId=${feature.id}&title=${encodeURIComponent(feature.name)}&prompt=${encodeURIComponent(feature.description)}`)}
              >
                <BrainCircuit size={14} /> Functie brainstormen
              </Button>
              <Badge variant={includedInActivePack ? "default" : "secondary"}>
                {includedInActivePack ? "Opgenomen in actief contextpakket" : "Niet in actief contextpakket"}
              </Badge>
              {labRoutesAvailable ? <Button
                size="sm"
                variant="outline"
                onClick={() => navigate(`/projects/${project.id}/checks`)}
              >
                <ShieldAlert size={14} /> Controles openen
              </Button> : null}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="border-dashed">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
          <div>
            <p className="font-medium">Gegevensbron van functiedetail</p>
            <p className="text-muted-foreground">
              {projectBrainClientMode === "real"
                ? "De livemodus leest de functie en het bewijs uit de backend."
                : "De lokale modus leest de lokale functiekaart en bewijstestgegevens."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={projectBrainClientMode === "real" ? "default" : "secondary"}>
              {projectBrainClientMode === "real" ? "Live gegevens" : "Lokale gegevens"}
            </Badge>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                featureResource.reload();
                evidenceResource.reload();
              }}
            >
              <RefreshCw size={14} className="mr-2" /> Detail opnieuw laden
            </Button>
          </div>
          {(featureResource.error || evidenceResource.error) && (
            <p className="basis-full text-xs text-destructive">
              Functiedetail lezen mislukt: {(featureResource.error ?? evidenceResource.error)?.message}
            </p>
          )}
        </CardContent>
      </Card>

      <Tabs defaultValue="overview" className="w-full">
        <TabsList className="grid w-full md:grid-cols-6">
          <TabsTrigger value="overview">Overzicht</TabsTrigger>
          <TabsTrigger value="evidence">Bewijs</TabsTrigger>
          <TabsTrigger value="analysis">AI-analyse</TabsTrigger>
          <TabsTrigger value="linked">Gekoppeld werk</TabsTrigger>
          <TabsTrigger value="relationships">Relaties</TabsTrigger>
          <TabsTrigger value="history">Geschiedenis</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Functiedossier</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground space-y-2">
                <p>Functiestatus: {valueLabel(feature.status)}</p>
                <p>Gezondheidsscore: {feature.health}</p>
                <p>Gekoppelde bugs: {feature.bugs.length}</p>
                <p>Gekoppelde taken: {feature.tasks.length}</p>
                <p>Gekoppelde beslissingen: {feature.decisions.length}</p>
                <p>Bewijsstukken: {feature.codeEvidence.length + featureEvidence.length}</p>
                <p>Actief contextpakket: {activePack?.title ?? "none"}</p>
                <p>
                  Controles gekoppeld aan deze functie: {includedChecks.length}
                </p>
              </CardContent>
            </Card>
            <TrustPanel title="Functie" trust={featureTrust} />
          </div>
        </TabsContent>

        <TabsContent value="evidence" className="space-y-4">
          <EvidenceList items={feature.codeEvidence} />
          <div className="grid gap-3">
            {featureEvidence.length === 0 ? (
              <Card className="p-3">
                <p className="text-sm text-muted-foreground">Nog geen centrale bewijsstukken gekoppeld.</p>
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
                    Bron: {entry.source} • Zekerheid: {entry.confidence}%
                  </p>
                  {entry.route && <Link className="text-xs underline" to={entry.route}>Doel openen</Link>}
                </Card>
              ))
            )}
          </div>
          <TrustPanel title="Bewijsindex" trust={featureTrust} />
        </TabsContent>

        <TabsContent value="analysis" className="space-y-4">
          <div className="grid gap-4">
            {feature.aiSuggestions.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nog geen AI-bevindingen voor deze functie.</p>
            ) : (
              feature.aiSuggestions.map((suggestion) => (
                <Card key={suggestion.id}>
                  <CardHeader>
                    <CardTitle className="text-base">{suggestion.title}</CardTitle>
                    <CardDescription>{suggestion.type}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <p className="text-sm text-muted-foreground">{suggestion.description}</p>
                    <p className="text-xs text-muted-foreground">Bestand: {suggestion.file}</p>
                    <TrustPanel
                      title="AI-suggestie"
                      trust={{
                        source: suggestion.trust?.source ?? "unknown",
                        confidence: suggestion.trust?.confidence ?? featureTrust.confidence,
                        evidence: suggestion.trust?.evidence ?? featureTrust.evidence,
                        lastChecked: suggestion.trust?.lastChecked ?? featureTrust.lastChecked,
                        approvalState: suggestion.trust?.approvalState ?? featureTrust.approvalState,
                      }}
                    />
                    <div className="flex flex-wrap gap-2">
                      {labRoutesAvailable ? <Button
                        size="sm"
                        variant="outline"
                        onClick={() => showFeatureCheckLinks(project.id, feature.id, navigate)}
                      >
                        Gerelateerde controles openen
                      </Button> : null}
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
              <CardTitle>Gekoppelde werkitems</CardTitle>
              <CardDescription>Alle gekoppelde bugs, taken en beslissingen voor deze functie.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {feature.bugs.map((bug) => (
                <div key={bug.id} className="flex items-center justify-between p-3 rounded-md bg-muted/30">
                  <div className="flex items-center gap-2">
                    <Bug size={14} className="text-destructive" />
                    <span className="text-sm font-medium">{bug.title}</span>
                  </div>
                  <span className="text-xs text-muted-foreground">{valueLabel(bug.status)}</span>
                </div>
              ))}
              {feature.tasks.map((task) => (
                <div key={task.id} className="flex items-center justify-between p-3 rounded-md bg-muted/30">
                  <div className="flex items-center gap-2">
                    <CheckSquare size={14} className="text-info" />
                    <span className="text-sm font-medium">{task.title}</span>
                  </div>
                  <span className="text-xs text-muted-foreground">{valueLabel(task.status)}</span>
                </div>
              ))}
              {feature.decisions.map((decision) => (
                <div key={decision.id} className="flex items-center justify-between p-3 rounded-md bg-muted/30">
                  <div className="flex items-center gap-2">
                    <MessageSquare size={14} className="text-info" />
                    <span className="text-sm font-medium">{decision.title}</span>
                  </div>
                  <span className="text-xs text-muted-foreground">{valueLabel(decision.status)}</span>
                </div>
              ))}
              {feature.bugs.length === 0 && feature.tasks.length === 0 && feature.decisions.length === 0 && (
                <p className="text-sm text-muted-foreground">Nog geen gekoppeld werk.</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="relationships" className="space-y-4">
          {featureRelationships.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nog geen relaties.</p>
          ) : (
            featureRelationships.map((relationship) => (
              <Card key={relationship.id}>
                <CardHeader>
                  <CardTitle className="text-base">
                    {`${relationship.from} -> ${relationship.to}`}
                  </CardTitle>
                  <CardDescription>
                    {relationship.type} (sterkte {relationship.strength}) bron {relationship.source}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <p className="text-muted-foreground">{relationship.rationale}</p>
                  <TrustPanel
                    title="Relatie"
                    trust={{
                      source: `relationship:${relationship.source}`,
                      confidence: relationship.confidence * 20,
                      evidence: [{ id: relationship.id, type: "analysis", refId: relationship.id, label: relationship.type }],
                      lastChecked: feature.trust.lastChecked,
                      approvalState: relationship.type === "conflicts_with" ? "rejected" : "approved",
                    }}
                  />
                  <Button asChild variant="outline" size="sm">
                    <Link to={`/projects/${project.id}/relationships`}>Grafiekcontext bekijken</Link>
                  </Button>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="history" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Build- en beoordelingsgeschiedenis</CardTitle>
              <CardDescription>Geschiedenis en bewijsmomentopnamen voor werk dat aan de functie is gekoppeld.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div>
                <p className="font-semibold">Momentopnamen</p>
                <ul className="text-muted-foreground mt-2 list-disc pl-6 space-y-1">
                  {historySnapshots.map((snapshot) => (
                    <li key={snapshot.id}>
                      {labRoutesAvailable ? <Link
                        to={`/projects/${project.id}/snapshots/${snapshot.id}`}
                        className="underline underline-offset-4"
                      >
                        {snapshot.id}
                      </Link> : snapshot.id}{" "}
                      - {snapshot.summary}
                    </li>
                  ))}
                </ul>
                {historySnapshots.length === 0 && <p className="text-muted-foreground">Nog geen momentopnamen aan deze functie gekoppeld.</p>}
              </div>
              <div>
                <p className="font-semibold">Controles</p>
                <ul className="text-muted-foreground mt-2 list-disc pl-6 space-y-1">
                  {includedChecks.map((check) => (
                    <li key={check.id}>
                      <span>{check.title}</span> - {valueLabel(check.status)} - {valueLabel(check.severity)}
                    </li>
                  ))}
                  {includedChecks.length === 0 && <li>Nog geen functiecontroles.</li>}
                </ul>
              </div>
              <div>
                <p className="font-semibold">Opgenomen in actief contextpakket</p>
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
