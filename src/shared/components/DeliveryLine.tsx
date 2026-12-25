import { ProjectSign } from "@/shared/components/ProjectSign";
import type { DeliveryLineStage } from "@/shared/lib/deliveryStages";
import { stationOwners } from "@/shared/lib/networkMap";
import { projectSign } from "@/shared/lib/projectIdentity";

/** One project's own line from the Netkaart, enlarged: where its current work is and who moves next. */
export const DeliveryLine = ({ projectId, stages, label }: { projectId: string; stages: DeliveryLineStage[]; label: string }) => {
  const { color } = projectSign(projectId);
  const position = Math.max(0, stages.findIndex((stage) => stage.current));
  return <ol className="pb-line" aria-label={label} style={{ "--pb-line-color": color, gridTemplateColumns: `repeat(${stages.length}, minmax(0, 1fr))` } as React.CSSProperties}>
    {stages.map((stage, index) => <li key={stage.id} className="pb-line-stage" data-tone={stage.tone} data-passed={index < position || undefined} data-current={stage.current || undefined} aria-current={stage.current ? "step" : undefined}>
      <span className="pb-line-track" aria-hidden="true">
        {index < stages.length - 1 ? <span className="pb-line-rail" data-flow={index === position - 1 && stages[position].live ? "true" : undefined} /> : null}
        <span className="pb-line-node">{stage.current ? <ProjectSign projectId={projectId} size={23} plain /> : null}</span>
      </span>
      <span className="pb-line-text">
        <span className="pb-line-label">{stage.label}</span>
        <span className="pb-line-detail">{stage.current ? stage.detail : stationOwners[index]}</span>
        {stage.marker ? <span className="sr-only">, {stage.marker}</span> : null}
      </span>
    </li>)}
  </ol>;
};
