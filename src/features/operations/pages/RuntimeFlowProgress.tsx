"use client";

import { CheckCircle2, Circle, PackagePlus, Route } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { showSuccess } from "@/utils/toast";
import { useOperationRuntime } from "../lib/operationRuntime";

type RuntimeFlowProgressProps = {
  projectId?: string;
  compact?: boolean;
};

type FlowStep = {
  key: string;
  label: string;
  description: string;
  complete: boolean;
  count: number;
  nextAction: string;
};

const RuntimeFlowProgress = ({ projectId, compact = false }: RuntimeFlowProgressProps) => {
  const {
    captureItems,
    reviewItems,
    truthItems,
    handoffBundles,
    operatingLog,
    createHandoffBundle,
    runGuidedVerticalSlice,
  } = useOperationRuntime(projectId);

  const pendingReviews = reviewItems.filter((item) => !item.reviewStatus || item.reviewStatus === "pending");
  const decidedReviews = reviewItems.filter((item) => item.reviewStatus && item.reviewStatus !== "pending");
  const codexHandoffs = handoffBundles.filter((item) => item.target === "codex-task");

  const steps: FlowStep[] = [
    {
      key: "capture",
      label: "Vastleggen",
      description: "Ruwe notities, Codex-uitvoer, bugs of documentatiefragmenten worden vastgelegd.",
      complete: captureItems.length > 0,
      count: captureItems.length,
      nextAction: "Voeg een vastlegging toe in Vastleggen.",
    },
    {
      key: "review",
      label: "Beoordeling",
      description: "Vastgelegde of gegenereerde suggesties wachten op goedkeuring.",
      complete: reviewItems.length > 0,
      count: reviewItems.length,
      nextAction: "Stuur een vastlegging of AI-uitvoer naar Beoordelingen.",
    },
    {
      key: "decision",
      label: "Beslissing",
      description: "Beoordelingsitems worden geaccepteerd, omgezet, samengevoegd of afgewezen.",
      complete: decidedReviews.length > 0,
      count: decidedReviews.length,
      nextAction: "Accepteer, zet om of voeg een openstaand beoordelingsitem samen.",
    },
    {
      key: "truth",
      label: "Vastgestelde projectkennis",
      description: "Geaccepteerde beslissingen worden lokale vastgestelde projectkennis.",
      complete: truthItems.length > 0,
      count: truthItems.length,
      nextAction: "Accepteer, zet om of voeg een beoordelingsitem samen om het register van projectkennis te vullen.",
    },
    {
      key: "handoff",
      label: "Overdracht",
      description: "Projectkennis en beoordelingscontext worden een bundel voor context, Codex of huidige toestand.",
      complete: handoffBundles.length > 0,
      count: handoffBundles.length,
      nextAction: "Maak een overdrachtsbundel van de vastgestelde projectkennis.",
    },
    {
      key: "codex",
      label: "Codex-taak",
      description: "Een overdracht voor Codex is klaar voor externe uitvoering.",
      complete: codexHandoffs.length > 0,
      count: codexHandoffs.length,
      nextAction: "Maak een Codex-overdracht of kopieer een voorbeeld van een Codex-taak.",
    },
    {
      key: "trace",
      label: "Spoor",
      description: "Belangrijke acties worden in het logboek vastgelegd.",
      complete: operatingLog.length > 0,
      count: operatingLog.length,
      nextAction: "Voer een stap voor beoordeling, actie of overdracht uit om sporen te maken.",
    },
  ];

  const completed = steps.filter((step) => step.complete).length;
  const nextStep = steps.find((step) => !step.complete);
  const percentage = Math.round((completed / steps.length) * 100);

  const createSuggestedHandoff = () => {
    if (!truthItems.length) {
      showSuccess("Accepteer of zet eerst een item in Beoordelingen om");
      return;
    }
    const target = codexHandoffs.length ? "context-pack" : "codex-task";
    const bundle = createHandoffBundle(target, target === "codex-task" ? "Codex-overdracht van verticale doorsnede" : "Contextoverdracht van verticale doorsnede");
    showSuccess(bundle ? `${bundle.title} created` : "Overdracht kon niet worden gemaakt");
  };

  const runGuidedFlow = () => {
    const result = runGuidedVerticalSlice();
    showSuccess(result?.message ?? "Begeleide verticale doorsnede kon niet worden gemaakt");
  };

  return (
    <Card className="">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Route size={18} />
              Voortgang van verticale doorsnede
            </CardTitle>
            <CardDescription>
              Volgt de kernlus van ProjectBrain van vastleggen naar beoordeling, vastgestelde projectkennis, overdracht, Codex-taak en spoor.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge>{percentage}% klaar</Badge>
            <Badge variant="outline">{completed}/{steps.length} stappen</Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className={`grid gap-3 ${compact ? "grid-cols-1 md:grid-cols-2" : "grid-cols-1 md:grid-cols-2 xl:grid-cols-4"}`}>
          {steps.map((step) => {
            const Icon = step.complete ? CheckCircle2 : Circle;
            return (
              <div key={step.key} className="pb-tile p-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-2 font-semibold">
                    <Icon size={15} className={step.complete ? "text-info" : "text-muted-foreground"} />
                    {step.label}
                  </p>
                  <Badge variant={step.complete ? "default" : "secondary"}>{step.count}</Badge>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">{step.description}</p>
              </div>
            );
          })}
        </div>

        <div className="pb-tile flex flex-wrap items-center justify-between gap-3 p-3 text-sm">
          <div>
            <p className="font-medium">Beste volgende stap</p>
            <p className="text-muted-foreground">{nextStep ? nextStep.nextAction : "De lokale verticale doorsnede is compleet genoeg voor de export- en importtest."}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={runGuidedFlow}>
              <Route size={14} className="mr-2" />
              Begeleide lokale doorsnede uitvoeren
            </Button>
            <Button size="sm" variant="outline" onClick={createSuggestedHandoff}>
              <PackagePlus size={14} className="mr-2" />
              Voorgestelde overdracht maken
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default RuntimeFlowProgress;
