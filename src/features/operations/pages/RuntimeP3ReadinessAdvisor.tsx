"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, ClipboardCopy, Database, FileText, Rocket, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { showSuccess } from "@/utils/toast";
import { useOperationRuntime } from "../lib/operationRuntime";

type RuntimeP3ReadinessAdvisorProps = {
  projectId?: string;
  compact?: boolean;
};

const RuntimeP3ReadinessAdvisor = ({ projectId, compact = false }: RuntimeP3ReadinessAdvisorProps) => {
  const runtime = useOperationRuntime(projectId);
  const [markdownPreview, setMarkdownPreview] = useState("");

  const p2Gate = runtime.runtimeDeliveryGates.find((gate) => gate.id === "p2-database-smoke");
  const validationGate = runtime.runtimeDeliveryGates.find((gate) => gate.id === "local-validation");
  const verticalGate = runtime.runtimeDeliveryGates.find((gate) => gate.id === "vertical-slice-proof");
  const handoffGate = runtime.runtimeDeliveryGates.find((gate) => gate.id === "handoff-readiness");
  const p2Todos = runtime.todoItems.filter((todo) =>
    todo.title.toLowerCase().includes("p2") ||
    todo.description.toLowerCase().includes("smoke:p2") ||
    todo.linkedEntityIds.includes("p2-database-smoke"),
  );
  const openP2Todos = p2Todos.filter((todo) => todo.status !== "done");

  const readinessChecks = useMemo(() => [
    {
      id: "source-validation",
      title: "Broncontrole geslaagd",
      ok: validationGate?.status === "done",
      detail: validationGate?.status === "done" ? "De lokale controlepoort is afgevinkt." : "Voer validate:all, audit:release, audit:runtime en doctor lokaal uit.",
    },
    {
      id: "p2-smoke",
      title: "P2-databasesmoketest bewezen",
      ok: p2Gate?.status === "done",
      detail: p2Gate?.status === "done" ? "De P2-poort is in het lokale systeem als voltooid gemarkeerd." : "Draai lokaal Postgres, migreer, seed, smoke:p2 en smoke:p3 om de pariteit opnieuw te bewijzen.",
    },
    {
      id: "vertical-slice",
      title: "Bewijs voor verticale doorsnede aanwezig",
      ok: Boolean(verticalGate?.status === "done" || runtime.handoffBundles.length),
      detail: runtime.handoffBundles.length ? `${runtime.handoffBundles.length} overdrachtspakket(ten) aanwezig.` : "Voer de begeleide lokale doorsnede uit of maak een Codex- of contextoverdracht.",
    },
    {
      id: "handoff",
      title: "Implementatieoverdracht beschikbaar",
      ok: Boolean(handoffGate?.status === "done" || runtime.handoffBundles.some((bundle) => bundle.target === "codex-task")),
      detail: runtime.handoffBundles.some((bundle) => bundle.target === "codex-task") ? "Er bestaat een overdracht voor Codex." : "Maak een Codex-overdracht van vastgestelde projectkennis voordat je de databasepariteit uitbreidt.",
    },
    {
      id: "blocking-todos",
      title: "Geen open P2-blokkades",
      ok: openP2Todos.length === 0 && p2Todos.length > 0,
      detail: openP2Todos.length ? `${openP2Todos.length} P2-gerelateerde todo's staan nog open.` : p2Todos.length ? "P2-gerelateerde todo's zijn voltooid." : "Maak todo's voor de P2-poort en rond ze af met bewijs.",
    },
  ], [handoffGate?.status, openP2Todos.length, p2Gate?.status, p2Todos.length, runtime.handoffBundles, validationGate?.status, verticalGate?.status]);

  const passedCount = readinessChecks.filter((check) => check.ok).length;
  const readinessScore = Math.round((passedCount / readinessChecks.length) * 100);
  const isParityProofReady = readinessChecks.every((check) => check.ok);

  const createP3Todos = () => {
    const todos = [
      runtime.addTodo({
        title: "Seedpariteit van functiegroepen, functies en bewijs controleren",
        description: "Draai de databaseseed-pariteit voor FeatureGroup, Feature en Evidence opnieuw en leg het smoke:p3-bewijs vast.",
        priority: "important",
        source: "gate",
        linkedEntityIds: ["p3-feature-evidence-parity"],
      }),
      runtime.addTodo({
        title: "Repositorypariteit van functies en bewijs controleren",
        description: "Controleer dat de Prisma-repositories de fixture-terugval en het DTO-envelopgedrag nog behouden.",
        priority: "important",
        source: "gate",
        linkedEntityIds: ["p3-feature-evidence-parity"],
      }),
      runtime.addTodo({
        title: "smoke:p3 uitvoeren voor databasepariteit van functies en bewijs",
        description: "Bewijs dat functiegroepen, functies, functiedetails en bewijs uit de databasemodus kunnen worden gelezen.",
        priority: "important",
        source: "gate",
        linkedEntityIds: ["p3-feature-evidence-parity"],
      }),
    ].filter(Boolean);
    showSuccess(`${todos.length} todo's voor pariteitscontrole gemaakt.`);
  };

  const createP3Handoff = () => {
    const bundle = runtime.createHandoffBundle("codex-task", "Overdracht voor controle van databasepariteit van functies en bewijs");
    runtime.addTodo({
      title: "Pariteitsoverdracht gebruiken voor controle",
      description: "Gebruik de gegenereerde overdracht als contextbron om de databasepariteit van functies en bewijs opnieuw te controleren.",
      priority: "normal",
      source: "handoff",
      linkedEntityIds: bundle ? [bundle.id] : ["p3-feature-evidence-parity"],
    });
    showSuccess("Overdracht voor pariteitscontrole voorbereid.");
  };

  const exportReadiness = async () => {
    const markdown = [
      "# ProjectBrain Feature/Evidence Parity Proof Report",
      "",
      `Project: ${projectId ?? "unknown"}`,
      `Generated: ${new Date().toISOString()}`,
      `Readiness: ${readinessScore}%`,
      `Verdict: ${isParityProofReady ? "PARITY PROOF READY" : "PARITY PROOF INCOMPLETE"}`,
      "",
      "## Checks",
      ...readinessChecks.map((check) => `- [${check.ok ? "x" : " "}] ${check.title} — ${check.detail}`),
      "",
      "## Next Action",
      isParityProofReady
        ? "Use the existing P3 FeatureGroup / Feature / Evidence database parity path with fixture fallback preserved."
        : "Complete the missing checks above before extending database parity or claiming durable feature/evidence proof.",
      "",
      "## Scope Reminder",
      "- P3 covers database parity for FeatureGroup, Feature and Evidence.",
      "- No frontend switch by default.",
      "- No Vite middleware changes.",
      "- Fixture fallback remains available even when database mode is proven.",
    ].join("\n");
    setMarkdownPreview(markdown);
    try {
      await navigator.clipboard?.writeText(markdown);
      showSuccess("Pariteitsrapport gekopieerd");
    } catch {
      showSuccess("Pariteitsrapport voorbereid; klembord niet beschikbaar");
    }
  };

  return (
    <Card className="">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Rocket size={18} />
              Pariteitsbewijs voor functies en bewijs
            </CardTitle>
            <CardDescription>
              Controleert of het bestaande P3-pad voor databasepariteit van functies en bewijs lokaal is bewezen, voordat er meer pariteitswerk bijkomt.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant={isParityProofReady ? "default" : "secondary"}>{readinessScore}% bewijs</Badge>
            <Badge variant={isParityProofReady ? "default" : "destructive"}>{isParityProofReady ? "Pariteit bewezen" : "Bewijs onvolledig"}</Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className={`grid gap-3 ${compact ? "grid-cols-1" : "grid-cols-1 lg:grid-cols-5"}`}>
          {readinessChecks.map((check) => (
            <div key={check.id} className="pb-tile p-3 text-sm">
              <div className="flex items-center gap-2 font-medium">
                {check.ok ? <CheckCircle2 size={15} className="text-info" /> : <AlertTriangle size={15} className="text-warning" />}
                <span>{check.title}</span>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">{check.detail}</p>
            </div>
          ))}
        </div>

        <div className="pb-tile p-3 text-sm">
          <div className="flex items-center gap-2 font-medium">
            <Database size={15} />
            Aanbevolen volgende actie
          </div>
          <p className="mt-1 text-muted-foreground">
            {isParityProofReady
              ? "De pariteit van functies en bewijs is betrouwbaar voor leesacties in databasemodus, terwijl de fixture-terugval en de mockmodus intact blijven."
              : "Breid de databasepariteit nog niet uit. Rond eerst de onvolledige controles af, vooral smoke:p2, smoke:p3 en de P2-bewijspoort."}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={createP3Todos}>Todo's voor pariteitsbewijs maken</Button>
          <Button size="sm" variant="outline" onClick={createP3Handoff}>Pariteitsoverdracht maken</Button>
          <Button size="sm" variant="outline" onClick={exportReadiness}>
            <ClipboardCopy size={14} className="mr-2" />
            Gereedheid exporteren
          </Button>
          <Button size="sm" variant="outline" onClick={() => runtime.completeDeliveryGate("p2-database-smoke")}>
            <ShieldCheck size={14} className="mr-2" />
            P2-poort als voltooid markeren
          </Button>
        </div>

        {markdownPreview ? (
          <div className="pb-tile p-3">
            <div className="flex items-center gap-2 text-sm font-medium">
              <FileText size={14} />
              Voorbeeld van pariteitsrapport in markdown
            </div>
            <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap rounded bg-background p-3 text-xs">{markdownPreview}</pre>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
};

export default RuntimeP3ReadinessAdvisor;
