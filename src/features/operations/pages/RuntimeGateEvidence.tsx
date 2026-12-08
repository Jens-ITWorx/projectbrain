"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, ClipboardCopy, FileCheck2, FileText, RefreshCcw, ShieldCheck, UploadCloud } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { ConfirmActionButton } from "@/shared/components/ConfirmActionButton";
import { Textarea } from "@/components/ui/textarea";
import { showSuccess } from "@/utils/toast";
import { readProjectJson, writeProjectJson } from "@/shared/lib/browserStorage";
import { useOperationRuntime } from "../lib/operationRuntime";

type RuntimeGateEvidenceProps = {
  projectId?: string;
  compact?: boolean;
};

type EvidenceStatus = "pass" | "partial" | "fail";

type GateEvidenceRecord = {
  id: string;
  projectId: string;
  pastedAt: string;
  status: EvidenceStatus;
  score: number;
  matchedSignals: string[];
  missingSignals: string[];
  rawOutput: string;
};

const signalChecks = [
  { id: "health", label: "Health endpoint", patterns: [/\/api\/health/i, /health.*200/i, /status.*ok/i] },
  { id: "projects", label: "Projects endpoint", patterns: [/\/api\/projects/i, /projects.*200/i, /widefrog/i] },
  { id: "workspace", label: "Workspace endpoint", patterns: [/workspace/i, /activeContextPackId/i, /cp-widefrog-core/i] },
  { id: "dna", label: "Project DNA endpoint", patterns: [/dna/i, /vision/i, /WideFrog/i] },
  { id: "missing", label: "Missing project error", patterns: [/PROJECT_NOT_FOUND/i, /404/i] },
  { id: "smoke", label: "Smoke script success", patterns: [/smoke:p2/i, /PASS/i, /passed/i, /exit code: 0/i] },
];

const storageKey = (projectId: string) => `projectbrain-runtime-gate:${projectId}:p2-evidence:v1`;

const analyzeEvidence = (projectId: string, rawOutput: string): GateEvidenceRecord => {
  const matchedSignals = signalChecks
    .filter((signal) => signal.patterns.some((pattern) => pattern.test(rawOutput)))
    .map((signal) => signal.label);
  const missingSignals = signalChecks
    .filter((signal) => !signal.patterns.some((pattern) => pattern.test(rawOutput)))
    .map((signal) => signal.label);
  const score = Math.round((matchedSignals.length / signalChecks.length) * 100);
  const status: EvidenceStatus = score >= 85 ? "pass" : score >= 45 ? "partial" : "fail";

  return {
    id: `p2-evidence-${Date.now()}`,
    projectId,
    pastedAt: new Date().toISOString(),
    status,
    score,
    matchedSignals,
    missingSignals,
    rawOutput,
  };
};

const RuntimeGateEvidence = ({ projectId, compact = false }: RuntimeGateEvidenceProps) => {
  const safeProjectId = projectId ?? "unknown";
  const runtime = useOperationRuntime(projectId);
  const [rawOutput, setRawOutput] = useState("");
  const [records, setRecords] = useState<GateEvidenceRecord[]>([]);
  const [markdownPreview, setMarkdownPreview] = useState("");

  useEffect(() => {
    if (!projectId) return;
    setRecords(readProjectJson<GateEvidenceRecord[]>(storageKey(projectId), []));
  }, [projectId]);

  useEffect(() => {
    if (!projectId) return;
    writeProjectJson(storageKey(projectId), records);
  }, [projectId, records]);

  const latest = records[0];
  const passRecords = records.filter((record) => record.status === "pass");

  const analyzedPreview = useMemo(() => rawOutput.trim() ? analyzeEvidence(safeProjectId, rawOutput) : undefined, [rawOutput, safeProjectId]);

  const saveEvidence = () => {
    if (!projectId || !rawOutput.trim()) return;
    const record = analyzeEvidence(projectId, rawOutput);
    setRecords((current) => [record, ...current].slice(0, 12));
    setRawOutput("");
    if (record.status === "pass") {
      runtime.completeDeliveryGate("p2-database-smoke");
      runtime.addTodo({
        title: "Review P2 smoke evidence",
        description: "P2 smoke output was captured as pass evidence. Review it before extending database parity or claiming durable project proof.",
        priority: "important",
        source: "gate",
        linkedEntityIds: [record.id, "p2-database-smoke"],
      });
      showSuccess("P2 evidence saved and database gate marked complete locally");
      return;
    }
    runtime.addTodo({
      title: "Complete missing P2 smoke evidence",
      description: record.missingSignals.length ? `Missing signals: ${record.missingSignals.join(", ")}.` : "P2 evidence needs a clearer smoke result.",
      priority: record.status === "fail" ? "critical" : "important",
      source: "gate",
      linkedEntityIds: [record.id, "p2-database-smoke"],
    });
    showSuccess("P2 evidence saved and follow-up todo created");
  };

  const exportMarkdown = () => {
    const markdown = [
      "# ProjectBrain P2 Smoke Evidence",
      "",
      `Project: ${safeProjectId}`,
      `Generated: ${new Date().toISOString()}`,
      `Evidence records: ${records.length}`,
      `Passing records: ${passRecords.length}`,
      "",
      "## Latest Evidence",
      latest ? [
        `- Status: ${latest.status}`,
        `- Score: ${latest.score}%`,
        `- Pasted: ${latest.pastedAt}`,
        `- Matched: ${latest.matchedSignals.join(", ") || "none"}`,
        `- Missing: ${latest.missingSignals.join(", ") || "none"}`,
      ].join("\n") : "- No evidence recorded yet.",
      "",
      "## Records",
      ...(records.length ? records.map((record) => `- ${record.pastedAt}: ${record.status.toUpperCase()} (${record.score}%)`) : ["- None"]),
    ].join("\n");
    setMarkdownPreview(markdown);
    navigator.clipboard?.writeText(markdown).then(() => showSuccess("P2 evidence markdown copied")).catch(() => showSuccess("P2 evidence markdown prepared; clipboard unavailable"));
  };

  const resetEvidence = () => {
    setRecords([]);
    setMarkdownPreview("");
    showSuccess("P2 evidence history reset");
  };

  return (
    <Card className="border-l-4 border-l-green-600">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <FileCheck2 size={18} />
              P2 Smoke Evidence Recorder
            </CardTitle>
            <CardDescription>
              Paste smoke:p2 or curl output here to turn database runtime evidence into a traceable local gate result.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant={latest?.status === "pass" ? "default" : latest ? "secondary" : "outline"}>{latest ? latest.status : "no evidence"}</Badge>
            <Badge variant="outline">{passRecords.length} pass</Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className={`grid gap-3 ${compact ? "grid-cols-1" : "grid-cols-1 xl:grid-cols-[1fr_340px]"}`}>
          <div className="space-y-3">
            <Textarea
              value={rawOutput}
              onChange={(event) => setRawOutput(event.target.value)}
              placeholder="Paste pnpm --filter projectbrain-api run smoke:p2 output or curl results here..."
              rows={compact ? 5 : 8}
            />
            {analyzedPreview ? (
              <div className="rounded-md border bg-muted/20 p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={analyzedPreview.status === "pass" ? "default" : analyzedPreview.status === "partial" ? "secondary" : "destructive"}>{analyzedPreview.status}</Badge>
                  <Badge variant="outline">{analyzedPreview.score}% evidence score</Badge>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">Matched: {analyzedPreview.matchedSignals.join(", ") || "none"}</p>
                <p className="text-xs text-muted-foreground">Missing: {analyzedPreview.missingSignals.join(", ") || "none"}</p>
              </div>
            ) : null}
          </div>

          {!compact ? (
            <div className="space-y-3 rounded-md border bg-muted/20 p-3">
              <div>
                <p className="text-sm font-medium">Evidence controls</p>
                <p className="text-xs text-muted-foreground">Save smoke output, mark the P2 gate when evidence is strong and export audit markdown.</p>
              </div>
              <Button size="sm" className="w-full justify-start" onClick={saveEvidence} disabled={!rawOutput.trim()}>
                <UploadCloud size={14} className="mr-2" />
                Save evidence
              </Button>
              <Button size="sm" variant="outline" className="w-full justify-start" onClick={exportMarkdown}>
                <ClipboardCopy size={14} className="mr-2" />
                Export evidence
              </Button>
              <ConfirmActionButton
                title="Reset P2 evidence history?"
                description="This clears the local P2 evidence history for this project. Export runtime state first if you need a copy."
                confirmLabel="Reset evidence history"
                cancelLabel="Keep evidence"
                onConfirm={resetEvidence}
                buttonProps={{ size: "sm", variant: "outline", className: "w-full justify-start" }}
              >
                <RefreshCcw size={14} className="mr-2" />
                Reset evidence history
              </ConfirmActionButton>
              <div className="rounded-md border bg-background p-3 text-xs text-muted-foreground">
                <div className="mb-2 flex items-center gap-2 font-medium text-foreground"><ShieldCheck size={14} /> What counts as strong evidence?</div>
                Health, projects, workspace, DNA, missing-project error and smoke success signals should all be present before extending database parity.
              </div>
            </div>
          ) : null}
        </div>

        {records.length ? (
          <div className="rounded-md border p-3">
            <p className="text-sm font-medium">Evidence history</p>
            <div className="mt-2 space-y-2">
              {records.slice(0, 4).map((record) => (
                <div key={record.id} className="flex flex-wrap items-center justify-between gap-2 rounded bg-muted/30 p-2 text-xs">
                  <span>{new Date(record.pastedAt).toLocaleString()}</span>
                  <span className="flex items-center gap-2"><Badge variant={record.status === "pass" ? "default" : "outline"}>{record.status}</Badge>{record.score}%</span>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {markdownPreview ? (
          <div className="rounded-md border bg-muted/20 p-3">
            <p className="flex items-center gap-2 text-sm font-medium"><FileText size={14} /> Evidence markdown preview</p>
            <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded bg-background p-3 text-xs">{markdownPreview}</pre>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
};

export default RuntimeGateEvidence;
