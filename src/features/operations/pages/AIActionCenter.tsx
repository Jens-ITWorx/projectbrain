"use client";

import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { BrainCircuit, History, Play, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { PageHeader } from "@/components/ui/PageHeader";
import { mockAIActions, mockCodexTasks, mockCurrentStateReports } from "@/shared/lib/mock-data";
import { useOperationRuntime } from "../lib/operationRuntime";
import { showSuccess } from "@/utils/toast";
import CurrentStatePanel from "./CurrentStatePanel";
import CodexTaskPreview from "./CodexTaskPreview";

const inputSources = ["Project DNA", "Constitution", "Feature Map", "Architecture", "Capture Items", "Context Pack", "Checks"];
const outputTargets = ["Review Queue", "Context Pack", "Documentation", "Roadmap"];
const actionGroups = ["all", "feature growth", "quality", "documentation", "project memory", "handoff"] as const;

const actionGroupFor = (label: string): (typeof actionGroups)[number] => {
  const normalized = label.toLowerCase();
  if (normalized.includes("doc")) return "documentation";
  if (normalized.includes("codex") || normalized.includes("build")) return "handoff";
  if (normalized.includes("decision") || normalized.includes("memory") || normalized.includes("current state")) return "project memory";
  if (normalized.includes("bug") || normalized.includes("missing") || normalized.includes("verification") || normalized.includes("risk")) return "quality";
  return "feature growth";
};

type GeneratedOutput = {
  id: string;
  title: string;
  kind: string;
  destination: string;
  confidence: number;
  summary: string;
};
const outputKindFor = (label: string) => {
  const normalized = label.toLowerCase();
  if (normalized.includes("bug")) return "bug candidates";
  if (normalized.includes("decision")) return "decision candidates";
  if (normalized.includes("current state")) return "current state report";
  if (normalized.includes("codex")) return "codex task preview";
  if (normalized.includes("doc")) return "documentation updates";
  if (normalized.includes("memory")) return "memory rule candidates";
  return "feature candidates";
};

const makeOutputs = (label: string, target: string): GeneratedOutput[] => {
  const outputKind = outputKindFor(label);
  if (outputKind === "current state report") {
    return [{
      id: `out-${Date.now()}-state`,
      title: "Generated Current State draft",
      kind: outputKind,
      destination: "Review Queue preview",
      confidence: 84,
      summary: "Summarizes what exists, what works, uncertain areas, risks, and next actions.",
    }];
  }
  if (outputKind === "codex task preview") {
    return [{
      id: `out-${Date.now()}-codex`,
      title: "Codex task draft from active context pack",
      kind: outputKind,
      destination: "Codex Task Preview",
      confidence: 81,
      summary: "Creates a constrained task with files, validation commands, and import instructions.",
    }];
  }
  return [
    {
      id: `out-${Date.now()}-a`,
      title: `${label}: primary ${outputKind}`,
      kind: outputKind,
      destination: target,
      confidence: 86,
      summary: "Ready for Review Queue preview. Reviewer must accept, edit, merge, reject, or convert.",
    },
    {
      id: `out-${Date.now()}-b`,
      title: `${label}: secondary ${outputKind}`,
      kind: outputKind,
      destination: target,
      confidence: 74,
      summary: "Lower-confidence suggestion with medium evidence strength.",
    },
  ];
};

const AIActionCenter = () => {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const [source, setSource] = useState(inputSources[0]);
  const [target, setTarget] = useState(outputTargets[0]);
  const [actionGroup, setActionGroup] = useState<(typeof actionGroups)[number]>("all");
  const [lastRun, setLastRun] = useState<string | undefined>();
  const [generatedOutputs, setGeneratedOutputs] = useState<GeneratedOutput[]>([]);
  const { reviewItems, aiActionRuns, addAIActionRun } = useOperationRuntime(projectId);

  const allActions = mockAIActions.filter((item) => item.projectId === projectId);
  const actions = actionGroup === "all" ? allActions : allActions.filter((item) => actionGroupFor(item.label) === actionGroup);
  const suggestions = useMemo(() => reviewItems.filter((item) => item.projectId === projectId), [reviewItems, projectId]);
  const currentState = mockCurrentStateReports.find((item) => item.projectId === projectId);
  const codexTask = mockCodexTasks.find((item) => item.projectId === projectId);

  const runAction = (label: string) => {
    const outputs = makeOutputs(label, target);
    const outputKind = outputKindFor(label);
    setLastRun(label);
    setGeneratedOutputs(outputs);
    const reviewInputs = outputs.map((output) => ({
      type: output.kind.includes("bug") ? "bug candidate" as const :
        output.kind.includes("decision") ? "decision candidate" as const :
        output.kind.includes("memory") ? "memory rule" as const :
        output.kind.includes("documentation") ? "documentation update" as const :
        "feature candidate" as const,
      title: output.title,
      description: output.summary,
      source: `ai-action:${label}`,
      priority: output.confidence > 84 ? "important" as const : "normal" as const,
      confidence: output.confidence,
      evidenceStrength: output.confidence > 82 ? "strong" as const : "medium" as const,
      suggestedAction: `Review ${output.kind} from ${label} before accepting it as project truth.`,
    }));
    const createdIds = addAIActionRun({ action: label, source, target, outputKind }, reviewInputs);
    showSuccess(`${label} generated ${createdIds.length} reviewable runtime item(s)`);
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="AI Action Center"
        subtitle="Structured AI operations. No chat-first mutation, no real AI calls."
        actions={
          <Button size="sm" variant="outline" onClick={() => navigate(`/projects/${projectId}/brainstorm?scope=research&mode=implementation&title=${encodeURIComponent("AI action strategy")}&prompt=${encodeURIComponent("Brainstorm the best next AI action, output target, review gate, and failure modes for this project.")}`)}>
            <BrainCircuit size={14} className="mr-2" /> Brainstorm action
          </Button>
        }
      />

      <Card className="border-l-4 border-l-primary">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles size={18} />
            Action setup
          </CardTitle>
          <CardDescription>Every action prepares reviewable suggestions before Review Queue acceptance. These previews are local only and do not call an AI provider.</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <label className="space-y-2 text-sm">
            <span className="font-medium">Input source</span>
            <select value={source} onChange={(event) => setSource(event.target.value)} className="h-10 w-full rounded-md border bg-background px-3">
              {inputSources.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <label className="space-y-2 text-sm">
            <span className="font-medium">Output target</span>
            <select value={target} onChange={(event) => setTarget(event.target.value)} className="h-10 w-full rounded-md border bg-background px-3">
              {outputTargets.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <label className="space-y-2 text-sm">
            <span className="font-medium">Action group</span>
            <select value={actionGroup} onChange={(event) => setActionGroup(event.target.value as typeof actionGroup)} className="h-10 w-full rounded-md border bg-background px-3">
              {actionGroups.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {actions.map((item) => (
          <Card key={item.id}>
            <CardHeader>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <CardTitle className="text-base">{item.label}</CardTitle>
                  <CardDescription>{item.inputSources.join(", ")}</CardDescription>
                </div>
                <div className="flex flex-col items-end gap-1"><Badge variant="outline">{item.status}</Badge><Badge variant="secondary">{actionGroupFor(item.label)}</Badge></div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Output: {outputKindFor(item.label)} to {item.outputDestination}. {item.requiresContextPack ? "Requires active Context Pack." : "Can run from project model."}
              </p>
              <Button size="sm" onClick={() => runAction(item.label)}>
                <Play size={14} className="mr-2" />
                Run preview action
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Result preview</CardTitle>
            <CardDescription>Generated output is local, reviewable preview state only. It does not update project truth or call an AI provider.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {lastRun ? <Badge>Last preview run: {lastRun} from {source} to {target}</Badge> : <Badge variant="outline">No preview action run yet</Badge>}
            {(generatedOutputs.length ? generatedOutputs : suggestions.map((item) => ({
              id: item.id,
              title: item.title,
              kind: item.type,
              destination: "Review Queue preview",
              confidence: item.confidence,
              summary: `${item.evidenceStrength} evidence - ${item.suggestedAction}`,
            }))).map((item) => (
              <div key={item.id} className="rounded-md border p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="text-sm font-semibold">{item.title}</p>
                  <Badge variant="outline">{item.kind}</Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{item.confidence}% confidence - {item.destination}</p>
                <p className="mt-2 text-sm text-muted-foreground">{item.summary}</p>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <History size={18} />
              Run history
            </CardTitle>
            <CardDescription>Local preview log of action runs in this session.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {aiActionRuns.length === 0 ? (
              <p className="text-sm text-muted-foreground">No preview runs yet.</p>
            ) : aiActionRuns.slice(0, 6).map((run) => (
              <div key={run.id} className="rounded-md border p-3 text-sm">
                <p className="font-medium">{run.action}</p>
                <p className="text-muted-foreground">{run.outputIds.length} {run.outputKind} from {run.source} to {run.target}</p>
                <p className="text-xs text-muted-foreground">{new Date(run.ranAt).toLocaleString()}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <CurrentStatePanel report={currentState} />
      <CodexTaskPreview task={codexTask} />
    </div>
  );
};

export default AIActionCenter;
