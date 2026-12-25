import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { ProjectSign, ProjectTile } from "@/shared/components/ProjectSign";
import { deliveryStageDefinitions } from "@/shared/lib/deliveryStages";
import { orderForMap, stationOwners, type NetworkLine } from "@/shared/lib/networkMap";
import { projectSign } from "@/shared/lib/projectIdentity";

const ROW = 60;
const HEAD = 56;
const MIN_MAP_WIDTH = 680;

const useWidth = () => {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => setWidth(Math.floor(element.getBoundingClientRect().width));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
};

type NetworkMapProps = { lines: NetworkLine[]; counts: number[]; selectedStation?: number; onStation: (index: number) => void };

/**
 * The Netkaart: every project under way is a line through the shared stations, with
 * its own sign at the head. Each row is one link and stations are real buttons; the
 * drawing itself is decorative and only repeats what they say.
 */
export const NetworkMap = ({ lines, counts, selectedStation, onStation }: NetworkMapProps) => {
  const [ref, width] = useWidth();
  const ordered = orderForMap(lines);
  const asMap = width >= MIN_MAP_WIDTH;

  const row = (line: NetworkLine, nameWidth?: number) => <Link to={line.route} className="pb-net-name" title={line.work}>
    {asMap ? null : <ProjectTile projectId={line.projectId} size={36} />}
    <span className="min-w-0 flex-1" style={nameWidth ? { maxWidth: nameWidth - 24 } : undefined}>
      <span className="pb-net-title block truncate">{line.name}</span>
      <span className="mt-0.5 block truncate text-[13px] leading-snug text-muted-foreground">{line.work}</span>
      {asMap ? <span className="sr-only">, {deliveryStageDefinitions[line.station].label}, {line.status}</span> : <>
        <span aria-hidden="true" className="mt-2 flex max-w-[320px] gap-1">{deliveryStageDefinitions.map((stage, index) => <span key={stage.id} className="h-1 flex-1 rounded-full" style={{ background: index <= line.station ? projectSign(line.projectId).color : "hsl(var(--pb-hairline))" }} />)}</span>
        <span className="pb-net-state mt-1.5 block text-sm" data-tone={line.tone}>{deliveryStageDefinitions[line.station].label}, {line.status}</span>
      </>}
    </span>
  </Link>;

  if (!asMap) return <div ref={ref}>{width ? <ul className="space-y-1">{lines.map((line) => <li key={line.projectId} className="py-2">{row(line)}</li>)}</ul> : <div style={{ height: 120 }} />}</div>;

  // A narrow map (detail column open) gives up name width and the owner line first.
  const NAMES = width < 880 ? 180 : 270;
  const height = HEAD + ROW * ordered.length;
  const start = NAMES + 12;
  const first = start + 52;
  const last = width - 52;
  const step = (last - first) / (deliveryStageDefinitions.length - 1);
  const stationX = (index: number) => first + index * step;
  const laneY = (index: number) => HEAD + ROW * index + ROW / 2;
  const roomy = step >= 112;
  const tight = step < 92;

  return <div ref={ref} className="pb-net" style={{ height }}>
    <div className="absolute inset-x-0 top-0 z-[1]">
      {deliveryStageDefinitions.map((stage, index) => <button key={stage.id} type="button" className="pb-net-station" style={{ left: stationX(index), width: Math.min(step - 6, 112), fontSize: tight ? 13 : 14 }} aria-pressed={selectedStation === index} onClick={() => onStation(index)} aria-label={`${stage.label}: ${counts[index]} ${counts[index] === 1 ? "opdracht" : "opdrachten"}. ${stage.detail}`}>
        <span className="block font-semibold leading-tight tracking-[-0.012em]">{tight && stage.id === "review" ? "PR" : stage.label}</span>{tight ? null : <span className="pb-net-owner block text-[13px] leading-snug text-muted-foreground">{stationOwners[index]}</span>}
      </button>)}
    </div>
    <ul className="absolute inset-x-0" style={{ top: HEAD }}>{ordered.map((line) => <li key={line.projectId} className="pb-net-row" style={{ height: ROW }}>{row(line, NAMES)}</li>)}</ul>
    <svg width={width} height={height} aria-hidden="true" className="pointer-events-none absolute inset-0">
      {ordered.map((line, index) => {
        const { color } = projectSign(line.projectId);
        const y = laneY(index);
        const x = stationX(line.station);
        return <g key={line.projectId} fill="none">
          <path className="pb-net-rest" d={`M${x} ${y}H${last}`} />
          <path className="pb-net-done" d={`M${start} ${y}H${x}`} style={{ stroke: color }} />
          {line.tone === "moving" ? <path className="pb-net-flow" d={`M${start} ${y}H${x}`} /> : null}
        </g>;
      })}
      {deliveryStageDefinitions.map((stage, station) => <g key={stage.id}>
        <rect className="pb-net-platform" data-selected={selectedStation === station} x={stationX(station) - 9} y={HEAD + 8} width={18} height={height - HEAD - 16} rx={9} />
        {ordered.map((line, index) => station === line.station ? null : <circle key={line.projectId} className={station < line.station ? undefined : "pb-net-stop"} cx={stationX(station)} cy={laneY(index)} r={station < line.station ? 4 : 2} style={station < line.station ? { fill: projectSign(line.projectId).color } : undefined} />)}
      </g>)}
    </svg>
    <div aria-hidden="true">{ordered.map((line, index) => {
      const { color } = projectSign(line.projectId);
      return <span key={line.projectId} className="pb-net-train" data-tone={line.tone} style={{ left: stationX(line.station), top: laneY(index), "--pb-sign": color } as CSSProperties}>
        <span className="pb-net-head"><ProjectSign projectId={line.projectId} size={20} plain /></span>
        {line.station < deliveryStageDefinitions.length - 1 && (roomy || line.tone === "you" || line.tone === "stuck") ? <span className="pb-net-state" data-tone={line.tone}>{line.status}</span> : null}
      </span>;
    })}</div>
  </div>;
};
