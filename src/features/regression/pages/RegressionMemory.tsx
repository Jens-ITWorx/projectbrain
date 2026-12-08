"use client";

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
      showError(`Regression memory entry ${id} not found.`);
      return;
    }

    const convertResult = convertRegressionToRuleMock({
      projectId: entry.projectId,
      regressionId: entry.id,
      ruleTitle: `Do Not Break: ${entry.title}`,
      ruleSeverity: "Security",
      idempotencyKey: `convert-regression-${entry.id}`,
    });

    if (!convertResult.success) {
      showError(convertResult.message || "Conversion failed.");
      return;
    }

    setConvertedToRule((state) => ({ ...state, [id]: !state[id] }));
    showSuccess(convertResult.message || `Regression ${id} converted to do-not-break rule.`);
  };

  const extractLesson = (entryId: string, summary: string) => {
    const result = createBuildJournalEntryMock({
      projectId: project.id,
      goal: `Extract regression lesson from ${entryId}`,
      targetTool: "regression-review",
      persona: "delivery-engineer",
      expectedOutput: summary,
      idempotencyKey: `extract-regression-lesson-${entryId}`,
    });

    if (result.success) {
      showSuccess(result.message || "Regression lesson extracted.");
    } else {
      showError(result.message || "Failed to extract regression lesson.");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Regression Memory"
        subtitle="Track recurring regressions and prevention rules as reusable intelligence."
      />

      <div className="grid md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Active entries</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{rules.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Active context pack</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="font-semibold">{activePack?.title ?? "none"}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Watch-state</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm">
              {rules.filter((entry) => entry.status === "watch").length} watch
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4">
        {rules.length === 0 ? (
          <Card>
            <CardHeader>
              <CardTitle>No regression memory entries yet</CardTitle>
              <CardDescription>No recurring regressions have been recorded in this project.</CardDescription>
            </CardHeader>
          </Card>
        ) : (
          rules.map((entry) => (
            <Card key={entry.id}>
              <CardHeader className="pb-2">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <CardTitle>{entry.title}</CardTitle>
                  <Badge variant={entry.status === "active" ? "destructive" : entry.status === "watch" ? "secondary" : "outline"}>
                    {entry.status}
                  </Badge>
                </div>
                <CardDescription>First seen: {new Date(entry.firstSeen).toLocaleString()} · occurrences: {entry.timesOccurred}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid md:grid-cols-2 gap-3 text-sm">
                  <div>
                    <p className="font-semibold text-muted-foreground">Typical cause</p>
                    <p className="text-muted-foreground">{entry.typicalCause}</p>
                  </div>
                  <div>
                    <p className="font-semibold text-muted-foreground">Prevention rule</p>
                    <p className="text-muted-foreground">{entry.preventionRule}</p>
                  </div>
                </div>
                <div>
                  <p className="text-sm font-semibold">Affected features</p>
                  <p className="text-xs text-muted-foreground">
                    {entry.affectedFeatureIds.join(", ") || "not linked"}
                  </p>
                </div>
                <div>
                  <p className="text-sm font-semibold">Trust metadata</p>
                  <p className="text-xs text-muted-foreground">
                    Source: {entry.trust.source} · Confidence: {entry.trust.confidence}% · Last checked: {new Date(entry.trust.lastChecked).toLocaleString()} · {entry.trust.approvalState}
                  </p>
                </div>
              <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => extractLesson(entry.id, entry.typicalCause)}>
                    <AlertTriangle size={14} className="mr-2" />
                    Extract lesson
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => toggleRuleConversion(entry.id)}>
                    <ShieldAlert size={14} className="mr-2" />
                    {convertedToRule[entry.id] ? "Already in Do Not Break rules" : "Convert to Do Not Break rule"}
                  </Button>
                  <Button size="sm" variant="outline" asChild>
                    <Link to={`/projects/${project.id}/builds`}>
                      <GitBranch size={14} className="mr-2" />
                      Linked build summary
                    </Link>
                  </Button>
                  <Button size="sm" variant="outline" asChild>
                    <Link to={`/projects/${project.id}/insights`}>
                      <Link2 size={14} className="mr-2" />
                      Open in insights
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
