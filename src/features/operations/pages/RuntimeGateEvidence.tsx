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
        title: "Beoordeel P2-smokebewijs",
        description: "De P2-smokeuitvoer is vastgelegd als bewijs van slagen. Beoordeel die voordat je de database uitbreidt of blijvend projectbewijs claimt.",
        priority: "important",
        source: "gate",
        linkedEntityIds: [record.id, "p2-database-smoke"],
      });
      showSuccess("P2-bewijs opgeslagen en databasepoort lokaal als voltooid gemarkeerd");
      return;
    }
    runtime.addTodo({
      title: "Vul ontbrekend P2-smokebewijs aan",
      description: record.missingSignals.length ? `Ontbrekende signalen: ${record.missingSignals.join(", ")}.` : "P2-bewijs heeft een duidelijker smokeresultaat nodig.",
      priority: record.status === "fail" ? "critical" : "important",
      source: "gate",
      linkedEntityIds: [record.id, "p2-database-smoke"],
    });
    showSuccess("P2-bewijs opgeslagen en vervolgtaak gemaakt");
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
    navigator.clipboard?.writeText(markdown).then(() => showSuccess("Markdown van P2-bewijs gekopieerd")).catch(() => showSuccess("Markdown van P2-bewijs voorbereid; klembord niet beschikbaar"));
  };

  const resetEvidence = () => {
    setRecords([]);
    setMarkdownPreview("");
    showSuccess("P2-bewijsgeschiedenis gereset");
  };

  return (
    <Card className="">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <FileCheck2 size={18} />
              Vastlegging van P2-smokebewijs
            </CardTitle>
            <CardDescription>
              Plak hier smoke:p2- of curl-uitvoer om databasebewijs om te zetten in een herleidbaar lokaal poortresultaat.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant={latest?.status === "pass" ? "default" : latest ? "secondary" : "outline"}>{latest ? latest.status : "geen bewijs"}</Badge>
            <Badge variant="outline">{passRecords.length} geslaagd</Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className={`grid gap-3 ${compact ? "grid-cols-1" : "grid-cols-1 xl:grid-cols-[1fr_340px]"}`}>
          <div className="space-y-3">
            <Textarea
              value={rawOutput}
              onChange={(event) => setRawOutput(event.target.value)}
              placeholder="Plak hier de uitvoer van pnpm --filter projectbrain-api run smoke:p2 of curl-resultaten..."
              rows={compact ? 5 : 8}
            />
            {analyzedPreview ? (
              <div className="pb-tile p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={analyzedPreview.status === "pass" ? "default" : analyzedPreview.status === "partial" ? "secondary" : "destructive"}>{analyzedPreview.status}</Badge>
                  <Badge variant="outline">{analyzedPreview.score}% bewijsscore</Badge>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">Gevonden: {analyzedPreview.matchedSignals.join(", ") || "none"}</p>
                <p className="text-xs text-muted-foreground">Ontbreekt: {analyzedPreview.missingSignals.join(", ") || "none"}</p>
              </div>
            ) : null}
          </div>

          {!compact ? (
            <div className="pb-tile space-y-3 p-3">
              <div>
                <p className="text-sm font-medium">Bewijsbesturing</p>
                <p className="text-xs text-muted-foreground">Sla de smokeuitvoer op, markeer de P2-poort als het bewijs sterk is en exporteer de audit als markdown.</p>
              </div>
              <Button size="sm" className="w-full justify-start" onClick={saveEvidence} disabled={!rawOutput.trim()}>
                <UploadCloud size={14} className="mr-2" />
                Bewijs opslaan
              </Button>
              <Button size="sm" variant="outline" className="w-full justify-start" onClick={exportMarkdown}>
                <ClipboardCopy size={14} className="mr-2" />
                Bewijs exporteren
              </Button>
              <ConfirmActionButton
                title="P2-bewijsgeschiedenis resetten?"
                description="Hiermee wis je de lokale P2-bewijsgeschiedenis van dit project. Exporteer eerst de toestand als je een kopie nodig hebt."
                confirmLabel="Bewijsgeschiedenis resetten"
                cancelLabel="Bewijs behouden"
                onConfirm={resetEvidence}
                buttonProps={{ size: "sm", variant: "outline", className: "w-full justify-start" }}
              >
                <RefreshCcw size={14} className="mr-2" />
                Bewijsgeschiedenis resetten
              </ConfirmActionButton>
              <div className="pb-tile p-3 text-xs text-muted-foreground">
                <div className="mb-2 flex items-center gap-2 font-medium text-foreground"><ShieldCheck size={14} /> Wat telt als sterk bewijs?</div>
                Health, projecten, werkruimte, DNA, de fout voor een ontbrekend project en het slagen van de smoketest moeten allemaal aanwezig zijn voordat je de database uitbreidt.
              </div>
            </div>
          ) : null}
        </div>

        {records.length ? (
          <div className="pb-tile p-3">
            <p className="text-sm font-medium">Bewijsgeschiedenis</p>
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
          <div className="pb-tile p-3">
            <p className="flex items-center gap-2 text-sm font-medium"><FileText size={14} /> Markdown-voorbeeld van bewijs</p>
            <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded bg-background p-3 text-xs">{markdownPreview}</pre>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
};

export default RuntimeGateEvidence;
