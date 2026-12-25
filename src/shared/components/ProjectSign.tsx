import { memo, type CSSProperties } from "react";
import { markEdges, markPoints, projectSign, type MarkEdge } from "@/shared/lib/projectIdentity";

const Mark = ({ edges, color, size, className, ...rest }: { edges: readonly MarkEdge[]; color: string; size: number; className?: string; x?: number; y?: number }) => {
  const used = new Set(edges.flat());
  // Centre on the points this sign really uses, so every sign sits in the middle of its tile.
  const xs = [...used].map((index) => markPoints[index][0]);
  const ys = [...used].map((index) => markPoints[index][1]);
  const left = (Math.min(...xs) + Math.max(...xs)) / 2 - 50;
  const top = (Math.min(...ys) + Math.max(...ys)) / 2 - 50;
  return <svg width={size} height={size} viewBox={`${left} ${top} 100 100`} aria-hidden="true" focusable="false" className={className} style={{ flex: "none", color }} {...rest}>
    {edges.map(([from, to]) => <path key={`${from}-${to}`} d={`M${markPoints[from].join(" ")}L${markPoints[to].join(" ")}`} stroke="currentColor" strokeWidth={10} strokeLinecap="round" />)}
    {[...used].map((index) => <circle key={index} cx={markPoints[index][0]} cy={markPoints[index][1]} r={9.5} fill="currentColor" />)}
  </svg>;
};

/** The sign of one project. Decorative: always show the project name next to it or as its label. */
export const ProjectSign = memo(({ projectId, size = 20, plain = false, ...rest }: { projectId: string; size?: number; /** Takes the surrounding text colour, for use on a coloured ground. */ plain?: boolean; className?: string; x?: number; y?: number }) => {
  const { edges, color } = projectSign(projectId);
  return <Mark edges={edges} color={plain ? "currentColor" : color} size={size} {...rest} />;
});
ProjectSign.displayName = "ProjectSign";

/** The ProjectBrain mark: all six points and every connection project signs are drawn from. */
export const BrandMark = ({ size = 24, className }: { size?: number; className?: string }) => <Mark edges={markEdges} color="currentColor" size={size} className={className} />;

/** The sign on a solid disc in the project colour: the standard avatar of a project. */
export const ProjectTile = ({ projectId, size = 36, className = "" }: { projectId: string; size?: number; className?: string }) => (
  <span aria-hidden="true" className={`pb-sign-tile ${className}`} style={{ width: size, height: size, "--pb-sign": projectSign(projectId).color } as CSSProperties}>
    <ProjectSign projectId={projectId} size={size * 0.58} plain />
  </span>
);
