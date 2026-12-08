"use client";

import { useMemo, useState } from "react";
import { BookOpenCheck, Database, FileText, RefreshCw, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { Textarea } from "@/components/ui/textarea";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { realClient } from "@/shared/api/realClient";
import {
  useProjectDocumentationItemsData,
  useProjectKnowledgeData,
  useProjectMemoryRulesData,
} from "@/shared/hooks/useProjectData";
import { showSuccess } from "@/utils/toast";

const isRealMode = projectBrainClientMode === "real";

type RuntimeKnowledgePersistencePilotProps = {
  projectId: string;
  compact?: boolean;
};

const RuntimeKnowledgePersistencePilot = ({ projectId, compact = false }: RuntimeKnowledgePersistencePilotProps) => {
  const documentation = useProjectDocumentationItemsData(projectId);
  const knowledge = useProjectKnowledgeData(projectId);
  const memoryRules = useProjectMemoryRulesData(projectId);
  const [draft, setDraft] = useState("P8 pilot note: persist this as documentation, knowledge, and memory so future context packs can reuse it.");
  const [busy, setBusy] = useState<string | undefined>();

  const totals = useMemo(() => ({
    docs: documentation.data?.length ?? 0,
    knowledge: knowledge.data?.length ?? 0,
    rules: memoryRules.data?.length ?? 0,
  }), [documentation.data?.length, knowledge.data?.length, memoryRules.data?.length]);

  const reloadAll = async () => {
    await Promise.all([documentation.reload(), knowledge.reload(), memoryRules.reload()]);
  };

  const createKnowledge = async () => {
    if (!isRealMode) return showSuccess("Local data mode preview: knowledge creation stays local until real mode is enabled");
    setBusy("knowledge");
    try {
      await realClient.knowledge.createKnowledge(projectId, {
        title: "P8 persisted knowledge note",
        category: "AI notes",
        content: draft,
        source: "runtime-p8-pilot",
        confidence: 86,
      });
      await knowledge.reload();
      showSuccess("Knowledge item persisted through real API");
    } finally {
      setBusy(undefined);
    }
  };

  const createMemoryRule = async () => {
    if (!isRealMode) return showSuccess("Local data mode preview: memory rule creation stays local until real mode is enabled");
    setBusy("memory");
    try {
      await realClient.memory.createMemoryRule(projectId, {
        title: "P8 runtime persistence rule",
        rule: draft,
        scope: "global",
        category: "Technical",
        severity: "High",
        includeInContextPacks: [],
      });
      await memoryRules.reload();
      showSuccess("Memory rule persisted through real API");
    } finally {
      setBusy(undefined);
    }
  };

  const createDocumentation = async () => {
    if (!isRealMode) return showSuccess("Local data mode preview: documentation creation stays local until real mode is enabled");
    setBusy("documentation");
    try {
      await realClient.documentation.createDocumentationItem(projectId, {
        title: "P8 runtime persistence note",
        kind: "decision log",
        status: "draft",
        content: draft,
        linkedFeatureIds: [],
        approvalState: "pending",
      });
      await documentation.reload();
      showSuccess("Documentation item persisted through real API");
    } finally {
      setBusy(undefined);
    }
  };

  return (
    <Card className="border-l-4 border-l-indigo-500">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <BookOpenCheck size={18} />
              Runtime Knowledge Persistence Pilot
            </CardTitle>
            <CardDescription>
              P8 bridge for documentation, knowledge, and memory writes. Real mode writes through Fastify; mock mode stays preview-only.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={isRealMode ? "default" : "secondary"}>{isRealMode ? "Live data" : "Local data"}</Badge>
            <Button size="sm" variant="outline" onClick={reloadAll} className="gap-2">
              <RefreshCw size={14} /> Reload
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Documentation</p><p className="text-2xl font-semibold">{totals.docs}</p></div>
          <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Knowledge</p><p className="text-2xl font-semibold">{totals.knowledge}</p></div>
          <div className="rounded-md border p-3"><p className="text-xs text-muted-foreground">Memory rules</p><p className="text-2xl font-semibold">{totals.rules}</p></div>
        </div>

        {!compact && (
          <Textarea value={draft} onChange={(event) => setDraft(event.target.value)} className="min-h-28" />
        )}

        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={createDocumentation} disabled={busy === "documentation"} className="gap-2"><FileText size={14} /> Persist documentation</Button>
          <Button size="sm" variant="outline" onClick={createKnowledge} disabled={busy === "knowledge"} className="gap-2"><Database size={14} /> Persist knowledge</Button>
          <Button size="sm" variant="outline" onClick={createMemoryRule} disabled={busy === "memory"} className="gap-2"><ShieldCheck size={14} /> Persist memory rule</Button>
        </div>

        {(documentation.error || knowledge.error || memoryRules.error) && (
          <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
            Real-mode P8 data could not be loaded. Check API, database mode, migration, and seed status.
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default RuntimeKnowledgePersistencePilot;
