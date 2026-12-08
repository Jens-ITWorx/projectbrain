"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, ChevronDown, ChevronUp, ClipboardCopy, ListChecks, Play, Route, ShieldCheck } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Checkbox, Textarea } from "@/components/ui";
import { useProject } from "@/shared/contexts/ProjectContext";
import type { GuidedWorkSessionEvidence, Project } from "@/shared/lib/model";
import { formatGuidedWorkSessionMarkdown, getGuidedWorkSession } from "@/shared/lib/projectGuidedWorkSession";
import { showSuccess } from "@/utils/toast";

type GuidedWorkSessionCardProps = {
  project: Project;
  compact?: boolean;
  onOpen?: (route: string) => void;
};

export const GuidedWorkSessionCard = ({ project, compact = false, onOpen }: GuidedWorkSessionCardProps) => {
  const { recordGuidedWorkSessionEvidence } = useProject();
  const session = useMemo(() => getGuidedWorkSession(project), [project]);
  const [started, setStarted] = useState(false);
  const [completedIds, setCompletedIds] = useState<Set<string>>(() => new Set());
  const [evidence, setEvidence] = useState("");
  const [done, setDone] = useState(false);
  const [savedRecord, setSavedRecord] = useState<GuidedWorkSessionEvidence | undefined>();
  const [expanded, setExpanded] = useState(!compact);
  const completedCount = completedIds.size;
  const allChecked = completedCount === session.checklist.length;

  const toggleChecklistItem = (id: string, checked: boolean) => {
    setCompletedIds((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const startSession = () => {
    setStarted(true);
    setExpanded(true);
    setDone(false);
    setSavedRecord(undefined);
    showSuccess("Guided work session started.");
  };

  const completeSession = () => {
    const record = recordGuidedWorkSessionEvidence(project.id, {
      evidenceNote: evidence,
      completedChecklistIds: Array.from(completedIds),
    });
    setSavedRecord(record);
    setDone(true);
    showSuccess(record ? "Guided work session saved to Project History." : "Guided work session marked done.");
  };

  const copySession = async () => {
    const markdown = formatGuidedWorkSessionMarkdown(project, evidence, Array.from(completedIds));
    try {
      await navigator.clipboard?.writeText(markdown);
      showSuccess("Guided work session copied.");
    } catch {
      showSuccess("Guided work session prepared; clipboard unavailable.");
    }
  };

  return (
    <Card className="border-l-4 border-l-sky-500 bg-sky-500/5">
      <CardHeader>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex flex-wrap gap-2">
              <Badge className="gap-1.5">
                <ListChecks size={12} />
                Guided work session
              </Badge>
              <Badge variant={started ? "secondary" : "outline"}>{started ? "active" : "not started"}</Badge>
              <Badge variant={done ? "secondary" : allChecked ? "outline" : "secondary"}>
                {completedCount}/{session.checklist.length} checked
              </Badge>
              {savedRecord ? <Badge variant="secondary">saved to history</Badge> : null}
            </div>
            <CardTitle className="mt-3">{session.title}</CardTitle>
            <CardDescription className="mt-1 max-w-3xl">{session.objective}</CardDescription>
          </div>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:justify-end">
            <Button className="gap-2" size="sm" onClick={startSession}>
              <Play size={14} />
              {started ? "Restart session" : "Start session"}
            </Button>
            <Button className="gap-2" size="sm" variant="outline" onClick={() => onOpen?.(session.route)}>
              <Route size={14} />
              Open route
            </Button>
            {compact ? (
              <Button className="gap-2" size="sm" variant="ghost" onClick={() => setExpanded((current) => !current)} aria-expanded={expanded}>
                {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                {expanded ? "Hide checklist" : "Show checklist"}
              </Button>
            ) : null}
          </div>
        </div>
      </CardHeader>
      {expanded ? <CardContent className={compact ? "grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]" : "grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]"}>
        <div className="space-y-3">
          {session.checklist.map((item) => (
            <label key={item.id} className="flex gap-3 rounded-lg border bg-background p-3 text-sm">
              <Checkbox
                className="mt-0.5"
                checked={completedIds.has(item.id)}
                onCheckedChange={(checked) => toggleChecklistItem(item.id, checked === true)}
              />
              <span>
                <span className="font-medium">{item.label}</span>
                <span className="mt-1 block text-xs leading-5 text-muted-foreground">{item.detail}</span>
              </span>
            </label>
          ))}
        </div>

        <div className="space-y-3 rounded-lg border bg-background/70 p-3">
          <div>
            <p className="text-sm font-semibold">Evidence note</p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              Capture what changed, what was validated, and what still needs review.
            </p>
          </div>
          <Textarea
            value={evidence}
            onChange={(event) => setEvidence(event.target.value)}
            rows={compact ? 4 : 6}
            placeholder="Example: completed repo intake, generated snapshot, copied validation output, no blockers left."
          />
          <div className="rounded-md border bg-muted/30 p-3 text-xs leading-5 text-muted-foreground">
            <ShieldCheck size={13} className="mr-1 inline" />
            Proof to move on: {session.proof}
          </div>
          <div className="flex flex-col gap-2">
            <Button size="sm" variant="outline" className="justify-start gap-2" onClick={copySession}>
              <ClipboardCopy size={14} />
              Copy session brief
            </Button>
            <Button
              size="sm"
              className="justify-start gap-2"
              title="Mark session done and save evidence"
              onClick={completeSession}
              disabled={!started || !allChecked || done}
            >
              <CheckCircle2 size={14} />
              Save to Project History
            </Button>
            {savedRecord ? (
              <Button size="sm" variant="outline" className="justify-start gap-2" onClick={() => onOpen?.(`/projects/${project.id}/history`)}>
                <Route size={14} />
                Open saved evidence
              </Button>
            ) : null}
          </div>
        </div>
      </CardContent> : null}
    </Card>
  );
};
