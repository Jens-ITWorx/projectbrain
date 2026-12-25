import { useMemo } from "react";
import { Link } from "react-router-dom";
import { ProjectTile } from "@/shared/components/ProjectSign";
import { useOptionalProject } from "@/shared/contexts/ProjectContext";
import { usePortfolioControlPlaneData } from "@/shared/hooks/usePortfolioSnapshot";
import { buildNetworkLines } from "@/shared/lib/networkMap";
import { projectEntryPath } from "@/shared/lib/routeRegistry";

const MAX_PROJECTS = 7;
const linkClass = "flex min-h-11 items-center gap-3 rounded-lg px-4 text-[15px] transition-colors hover:bg-foreground/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Pinned projects and projects under way; without a live portfolio the most recent ones. */
export const SidebarProjects = ({ onItemClick }: { onItemClick?: () => void }) => {
  const projects = useOptionalProject()?.projects;
  const { data } = usePortfolioControlPlaneData();
  const { title, items } = useMemo(() => {
    if (!data) return { title: "Recent", items: [...(projects ?? [])].sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt)).slice(0, MAX_PROJECTS).map(({ id, name }) => ({ id, name })) };
    const names = new Map(data.projects.map((project) => [project.id, project.name]));
    const pinned = data.pinnedProjectIds.filter((id) => names.has(id));
    const ids = [...new Set([...pinned, ...buildNetworkLines(data).map((line) => line.projectId)])].slice(0, MAX_PROJECTS);
    return { title: pinned.length ? "Vastgezet en onderweg" : "Onderweg", items: ids.map((id) => ({ id, name: names.get(id) ?? id })) };
  }, [data, projects]);
  if (!items.length) return null;
  return <section aria-label={title}>
    <p className="pb-label px-4 pb-1">{title}</p>
    <ul className="space-y-px">{items.map((project) => <li key={project.id}><Link to={projectEntryPath(project.id)} onClick={onItemClick} className={linkClass}><ProjectTile projectId={project.id} size={26} /><span className="min-w-0 truncate">{project.name}</span></Link></li>)}</ul>
  </section>;
};

/** Who ProjectBrain works with right now. Only shows what the backend actually reported. */
export const SidebarConnections = ({ onItemClick, inline = false }: { onItemClick?: () => void; inline?: boolean }) => {
  const { data, error } = usePortfolioControlPlaneData();
  const connections = data?.connections;
  if (!connections) return null;
  const { executors } = connections;
  const assistantOff = connections.assistant !== "enabled";
  const rows: Array<{ name: string; state: string; fault?: boolean; off?: boolean }> = error
    ? [{ name: "Verbindingen", state: "onbekend", fault: true }]
    : [
      assistantOff
        ? { name: "ChatGPT", state: "toegang uit", off: true }
        // Runs are scheduled wake-ups: between two runs nothing is connected, and that is no fault.
        : { name: "ChatGPT", state: executors.working ? `werkt aan ${executors.working}` : executors.connected ? "staat klaar" : "niet actief", off: !executors.working && !executors.connected },
      { name: "Gitea", state: connections.repositories === "connected" ? "verbonden" : "onbereikbaar", fault: connections.repositories !== "connected" },
      { name: "Analyse", state: connections.analysis === "unavailable" ? "onbereikbaar" : connections.analysis === "degraded" ? "hapert" : connections.analysis === "working" || connections.analysis === "running" ? "bezig" : "staat klaar", fault: connections.analysis === "unavailable" || connections.analysis === "degraded" },
    ];
  return <Link to="/settings" onClick={onItemClick} aria-label={`Verbindingen: ${rows.map((row) => `${row.name} ${row.state}`).join(", ")}`} className={inline ? "inline-flex flex-wrap gap-x-6 gap-y-1 rounded text-[13.5px] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" : "block border-t px-6 py-4 text-sm hover:bg-foreground/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"}>
    {rows.map((row) => <span key={row.name} className={inline ? "inline-flex items-center gap-2" : "flex justify-between gap-3 py-0.5"}><span className="flex items-center gap-2 font-medium"><span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${row.fault ? "bg-destructive" : row.off ? "bg-muted-foreground/40" : "bg-info"}`} />{row.name}</span><span className={row.fault ? "text-destructive" : "text-muted-foreground"}>{row.state}</span></span>)}
  </Link>;
};
