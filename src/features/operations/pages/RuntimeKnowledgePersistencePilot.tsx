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
    if (!isRealMode) return showSuccess("Voorbeeld in lokale modus: kennis blijft lokaal totdat live modus is ingeschakeld");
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
      showSuccess("Kennisitem opgeslagen via de echte API");
    } finally {
      setBusy(undefined);
    }
  };

  const createMemoryRule = async () => {
    if (!isRealMode) return showSuccess("Voorbeeld in lokale modus: geheugenregels blijven lokaal totdat live modus is ingeschakeld");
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
      showSuccess("Geheugenregel opgeslagen via de echte API");
    } finally {
      setBusy(undefined);
    }
  };

  const createDocumentation = async () => {
    if (!isRealMode) return showSuccess("Voorbeeld in lokale modus: documentatie blijft lokaal totdat live modus is ingeschakeld");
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
      showSuccess("Documentatie-item opgeslagen via de echte API");
    } finally {
      setBusy(undefined);
    }
  };

  return (
    <Card className="">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <BookOpenCheck size={18} />
              Pilot voor opslag van kennis
            </CardTitle>
            <CardDescription>
              P8-koppeling voor het schrijven van documentatie, kennis en geheugen. Live modus schrijft via Fastify; de testmodus blijft alleen voorbeeld.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={isRealMode ? "default" : "secondary"}>{isRealMode ? "Live gegevens" : "Lokale gegevens"}</Badge>
            <Button size="sm" variant="outline" onClick={reloadAll} className="gap-2">
              <RefreshCw size={14} /> Opnieuw laden
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Documentatie</p><p className="text-2xl font-semibold">{totals.docs}</p></div>
          <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Kennis</p><p className="text-2xl font-semibold">{totals.knowledge}</p></div>
          <div className="pb-tile p-3"><p className="text-xs text-muted-foreground">Geheugenregels</p><p className="text-2xl font-semibold">{totals.rules}</p></div>
        </div>

        {!compact && (
          <Textarea value={draft} onChange={(event) => setDraft(event.target.value)} className="min-h-28" />
        )}

        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={createDocumentation} disabled={busy === "documentation"} className="gap-2"><FileText size={14} /> Documentatie opslaan</Button>
          <Button size="sm" variant="outline" onClick={createKnowledge} disabled={busy === "knowledge"} className="gap-2"><Database size={14} /> Kennis opslaan</Button>
          <Button size="sm" variant="outline" onClick={createMemoryRule} disabled={busy === "memory"} className="gap-2"><ShieldCheck size={14} /> Geheugenregel opslaan</Button>
        </div>

        {(documentation.error || knowledge.error || memoryRules.error) && (
          <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
            P8-gegevens in live modus konden niet worden geladen. Controleer de API, de databasemodus, de migratie en de seedstatus.
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default RuntimeKnowledgePersistencePilot;
