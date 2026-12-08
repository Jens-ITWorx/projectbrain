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
      label: "Capture",
      description: "Raw notes, Codex output, bugs or docs snippets are captured.",
      complete: captureItems.length > 0,
      count: captureItems.length,
      nextAction: "Add a capture in Capture Center.",
    },
    {
      key: "review",
      label: "Review",
      description: "Captured or generated suggestions wait for governance.",
      complete: reviewItems.length > 0,
      count: reviewItems.length,
      nextAction: "Send a capture or AI output to Review Queue.",
    },
    {
      key: "decision",
      label: "Decision",
      description: "Review items are accepted, converted, merged or rejected.",
      complete: decidedReviews.length > 0,
      count: decidedReviews.length,
      nextAction: "Accept, convert or merge a pending review item.",
    },
    {
      key: "truth",
      label: "Accepted Truth",
      description: "Accepted decisions materialize as local project truth.",
      complete: truthItems.length > 0,
      count: truthItems.length,
      nextAction: "Accept/convert/merge a review item to populate the truth ledger.",
    },
    {
      key: "handoff",
      label: "Handoff",
      description: "Truth and review context become a current-state context bundle.",
      complete: handoffBundles.length > 0,
      count: handoffBundles.length,
      nextAction: "Create a runtime handoff bundle from accepted truth.",
    },
    {
      key: "codex",
      label: "Codex Task",
      description: "A Codex-oriented handoff is ready for external execution.",
      complete: codexHandoffs.length > 0,
      count: codexHandoffs.length,
      nextAction: "Create a Codex handoff or copy a Codex Task preview.",
    },
    {
      key: "trace",
      label: "Trace",
      description: "Important actions are written to the operating log.",
      complete: operatingLog.length > 0,
      count: operatingLog.length,
      nextAction: "Run a review/action/handoff step to create trace entries.",
    },
  ];

  const completed = steps.filter((step) => step.complete).length;
  const nextStep = steps.find((step) => !step.complete);
  const percentage = Math.round((completed / steps.length) * 100);

  const createSuggestedHandoff = () => {
    if (!truthItems.length) {
      showSuccess("Accept or convert a Review Queue item first");
      return;
    }
    const target = codexHandoffs.length ? "context-pack" : "codex-task";
    const bundle = createHandoffBundle(target, target === "codex-task" ? "Runtime vertical slice Codex handoff" : "Runtime vertical slice context handoff");
    showSuccess(bundle ? `${bundle.title} created` : "Handoff could not be created");
  };

  const runGuidedFlow = () => {
    const result = runGuidedVerticalSlice();
    showSuccess(result?.message ?? "Guided vertical slice could not be created");
  };

  return (
    <Card className="border-l-4 border-l-primary">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Route size={18} />
              Runtime Vertical Slice Progress
            </CardTitle>
            <CardDescription>
              Tracks the core ProjectBrain loop from capture to review, accepted truth, handoff, Codex task and trace.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge>{percentage}% ready</Badge>
            <Badge variant="outline">{completed}/{steps.length} steps</Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className={`grid gap-3 ${compact ? "grid-cols-1 md:grid-cols-2" : "grid-cols-1 md:grid-cols-2 xl:grid-cols-4"}`}>
          {steps.map((step) => {
            const Icon = step.complete ? CheckCircle2 : Circle;
            return (
              <div key={step.key} className="rounded-md border p-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-2 font-semibold">
                    <Icon size={15} className={step.complete ? "text-green-600" : "text-muted-foreground"} />
                    {step.label}
                  </p>
                  <Badge variant={step.complete ? "default" : "secondary"}>{step.count}</Badge>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">{step.description}</p>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-muted/30 p-3 text-sm">
          <div>
            <p className="font-medium">Next best runtime step</p>
            <p className="text-muted-foreground">{nextStep ? nextStep.nextAction : "The local runtime vertical slice is complete enough for export/import smoke."}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={runGuidedFlow}>
              <Route size={14} className="mr-2" />
              Run guided local slice
            </Button>
            <Button size="sm" variant="outline" onClick={createSuggestedHandoff}>
              <PackagePlus size={14} className="mr-2" />
              Create suggested handoff
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default RuntimeFlowProgress;
