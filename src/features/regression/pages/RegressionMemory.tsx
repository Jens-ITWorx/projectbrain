"use client";

import { valueLabel } from "@/shared/lib/valueLabels";
import React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, Badge, Button } from "@/components/ui";
import { PageHeader } from "@/components/ui/PageHeader";
import { ProjectRouteFallback } from "@/shared/components/ProjectRouteFallback";
import { useProject } from "@/shared/contexts/ProjectContext";
import { AlertTriangle, ShieldAlert, Link2, GitBranch } from "lucide-react";
import { createBuildJournalEntryMock, convertRegressionToRuleMock } from "@/shared/lib/projectbrainActions";
import { showError, showSuccess } from "@/utils/toast";
import { Link } from "react-router-dom";

const RegressionMemory = () => {
  const { projects, activeProjectId, regressionMemory, contextPacks } = useProject();
  const [convertedToRule, setConvertedToRule] = React.useState<Record<string, boolean>>({});
  const project = projects.find((item) => item.id === activeProjectId);

  if (!project) return <ProjectRouteFallback projectId={activeProjectId} />;

  const rules = regressionMemory.filter((entry) => entry.projectId === project.id);
  const activePack = contextPacks.find((pack) => pack.id === project.activeContextPackId);

  const toggleRuleConversion = (id: string) => {
    const entry = rules.find((item) => item.id === id);
    if (!entry) {
      showError(`Regressie-item ${id} niet gevonden.`);
      return;
    }

    const convertResult = convertRegressionToRuleMock({
      projectId: entry.projectId,
      regressionId: entry.id,
      ruleTitle: `Niet breken: ${entry.title}`,
      ruleSeverity: "Security",
      idempotencyKey: `convert-regression-${entry.id}`,
    });

    if (!convertResult.success) {
      showError(convertResult.message || "Omzetten mislukt.");
      return;
    }

    setConvertedToRule((state) => ({ ...state, [id]: !state[id] }));
    showSuccess(convertResult.message || `Regressie ${id} omgezet naar regel om niet te breken.`);
  };

  const extractLesson = (entryId: string, summary: string) => {
    const result = createBuildJournalEntryMock({
      projectId: project.id,
      goal: `Regressieles halen uit ${entryId}`,
      targetTool: "regression-review",
      persona: "delivery-engineer",
      expectedOutput: summary,
      idempotencyKey: `extract-regression-lesson-${entryId}`,
    });

    if (result.success) {
      showSuccess(result.message || "Regressieles opgehaald.");
    } else {
      showError(result.message || "Regressieles ophalen mislukt.");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Regressies"
        subtitle="Volg terugkerende regressies en preventieregels als herbruikbare kennis."
      />

      <div className="grid md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Actieve items</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{rules.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Actief contextpakket</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="font-semibold">{activePack?.title ?? "none"}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Onder toezicht</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm">
              {rules.filter((entry) => entry.status === "watch").length} onder toezicht
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4">
        {rules.length === 0 ? (
          <Card>
            <CardHeader>
              <CardTitle>Nog geen regressie-items</CardTitle>
              <CardDescription>In dit project zijn nog geen terugkerende regressies vastgelegd.</CardDescription>
            </CardHeader>
          </Card>
        ) : (
          rules.map((entry) => (
            <Card key={entry.id}>
              <CardHeader className="pb-2">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <CardTitle>{entry.title}</CardTitle>
                  <Badge variant={entry.status === "active" ? "destructive" : entry.status === "watch" ? "secondary" : "outline"}>
                    {valueLabel(entry.status)}
                  </Badge>
                </div>
                <CardDescription>Eerst gezien: {new Date(entry.firstSeen).toLocaleString()} · aantal keer voorgekomen: {entry.timesOccurred}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid md:grid-cols-2 gap-3 text-sm">
                  <div>
                    <p className="font-semibold text-muted-foreground">Typische oorzaak</p>
                    <p className="text-muted-foreground">{entry.typicalCause}</p>
                  </div>
                  <div>
                    <p className="font-semibold text-muted-foreground">Preventieregel</p>
                    <p className="text-muted-foreground">{entry.preventionRule}</p>
                  </div>
                </div>
                <div>
                  <p className="text-sm font-semibold">Getroffen functies</p>
                  <p className="text-xs text-muted-foreground">
                    {entry.affectedFeatureIds.join(", ") || "niet gekoppeld"}
                  </p>
                </div>
                <div>
                  <p className="text-sm font-semibold">Betrouwbaarheidsgegevens</p>
                  <p className="text-xs text-muted-foreground">
                    Bron: {entry.trust.source} · Zekerheid: {entry.trust.confidence}% · Laatst gecontroleerd: {new Date(entry.trust.lastChecked).toLocaleString()} · {valueLabel(entry.trust.approvalState)}
                  </p>
                </div>
              <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => extractLesson(entry.id, entry.typicalCause)}>
                    <AlertTriangle size={14} className="mr-2" />
                    Les ophalen
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => toggleRuleConversion(entry.id)}>
                    <ShieldAlert size={14} className="mr-2" />
                    {convertedToRule[entry.id] ? "Staat al in de regels om niet te breken" : "Omzetten naar regel om niet te breken"}
                  </Button>
                  <Button size="sm" variant="outline" asChild>
                    <Link to={`/projects/${project.id}/builds`}>
                      <GitBranch size={14} className="mr-2" />
                      Gekoppelde buildsamenvatting
                    </Link>
                  </Button>
                  <Button size="sm" variant="outline" asChild>
                    <Link to={`/projects/${project.id}/insights`}>
                      <Link2 size={14} className="mr-2" />
                      Openen in Inzichten
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
};

export default RegressionMemory;
