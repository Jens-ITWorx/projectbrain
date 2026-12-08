export type BuildLoopRailStepId =
  | "prompt-builder"
  | "handoff"
  | "session-pack"
  | "execution"
  | "execution-feedback"
  | "review-queue"
  | "current-state"
  | "build-loop";

export type BuildLoopRailStepStatus = "done" | "active" | "next" | "blocked";

const activeOrder: BuildLoopRailStepId[] = [
  "prompt-builder",
  "handoff",
  "session-pack",
  "execution",
  "execution-feedback",
  "review-queue",
  "current-state",
  "build-loop",
];

export const resolveBuildLoopRailStepStatus = ({
  id,
  activeStep,
  completed,
  hasPendingReview = false,
}: {
  id: BuildLoopRailStepId;
  activeStep: BuildLoopRailStepId;
  completed: boolean;
  hasPendingReview?: boolean;
}): BuildLoopRailStepStatus => {
  if (id === activeStep) return "active";
  if (completed) return "done";
  if (id === "review-queue" && hasPendingReview) return "next";
  return activeOrder.indexOf(id) === activeOrder.indexOf(activeStep) + 1 ? "next" : "blocked";
};
