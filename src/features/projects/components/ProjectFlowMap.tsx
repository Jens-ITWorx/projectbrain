import type { CSSProperties } from "react";
import {
  BookOpenCheck,
  CheckCheck,
  FileCode2,
  Lightbulb,
  ListChecks,
  ShieldCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { FeatureDelivery } from "@/shared/lib/featureDeliveryModel";

type FlowStageState = "blocked" | "complete" | "current" | "upcoming";

type ProjectFlowMapProps = {
  deliveryStatus?: FeatureDelivery["spec"]["status"];
  hasIdea: boolean;
  isLocalMode: boolean;
  projectId: string;
  onFocusIdea: () => void;
  onNavigate: (route: string) => void;
};

const deliveryProgress: Record<FeatureDelivery["spec"]["status"], number> = {
  draft: 2,
  awaiting_approval: 2,
  approved: 3,
  executing: 3,
  validating: 4,
  pull_request_open: 5,
  merged: 5,
  verified: 6,
  released: 6,
  blocked: 3,
  failed: 3,
  cancelled: 2,
  superseded: 2,
};

const ProjectFlowMap = ({ deliveryStatus, hasIdea, isLocalMode, onFocusIdea, onNavigate, projectId }: ProjectFlowMapProps) => {
  const activeIndex = deliveryStatus ? deliveryProgress[deliveryStatus] : hasIdea ? 1 : 0;
  const stages = [
    {
      id: "idea",
      label: "Verzoek",
      detail: "Leg vast wat je wilt veranderen.",
      icon: Lightbulb,
      action: onFocusIdea,
    },
    {
      id: "context",
      label: "Context",
      detail: "Laad projectkennis en bronnen.",
      icon: BookOpenCheck,
      action: () => onNavigate(`/projects/${projectId}/context-packs`),
    },
    {
      id: "plan",
      label: "Plan",
      detail: "Review scope en acceptatiecriteria.",
      icon: ListChecks,
      action: () => onNavigate(`/projects/${projectId}/initiatives`),
    },
    {
      id: "build",
      label: "Bouw",
      detail: isLocalMode ? "Verken uitvoering met lokale projectdata." : "Werk gecontroleerd op een aparte branch.",
      icon: FileCode2,
      action: () => onNavigate(`/projects/${projectId}/${isLocalMode ? "build-loop" : "develop"}`),
    },
    {
      id: "proof",
      label: "Bewijs",
      detail: "Koppel tests, wijzigingen en feedback.",
      icon: ShieldCheck,
      action: () => onNavigate(`/projects/${projectId}/execution-feedback`),
    },
    {
      id: "review",
      label: "Beoordeling",
      detail: "Maak bewijs pas na goedkeuring waar.",
      icon: CheckCheck,
      action: () => onNavigate(`/projects/${projectId}/review-queue`),
    },
  ] as const;

  const progress = stages.length > 1 ? Math.min(100, (activeIndex / (stages.length - 1)) * 100) : 0;
  const style = { "--flow-progress": `${progress}%` } as CSSProperties;

  return (
    <div className="project-flow-map" style={style}>
      <div className="project-flow-track" aria-hidden="true">
        <span className="project-flow-progress" />
        <span className="project-flow-pulse" />
      </div>
      <ol className="project-flow-stages" aria-label="Projectflow van verzoek tot goedgekeurde wijziging">
        {stages.map((stage, index) => {
          const state: FlowStageState = deliveryStatus === "blocked" && index === activeIndex
            ? "blocked"
            : index < activeIndex
              ? "complete"
              : index === activeIndex
                ? "current"
                : "upcoming";
          const Icon = stage.icon;
          return (
            <li key={stage.id} className="project-flow-stage" data-state={state}>
              <button
                type="button"
                onClick={stage.action}
                className={cn("project-flow-node", (state === "current" || state === "blocked") && "is-current")}
                aria-current={state === "current" || state === "blocked" ? "step" : undefined}
                aria-label={`${stage.label}: ${stage.detail}`}
              >
                <span className="project-flow-icon" aria-hidden="true"><Icon /></span>
                <span className="project-flow-copy">
                  <span className="project-flow-label">{stage.label}</span>
                  <span className="project-flow-detail">{stage.detail}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
};

export default ProjectFlowMap;
