import { useState } from "react";
import { ChevronDown, CircleDot, Clock3, ExternalLink, PauseCircle } from "lucide-react";
import { Badge } from "@/components/ui";
import { Progress } from "@/components/ui/progress";
import type { RunnerClaimDiagnosis, RuntimeJob, RuntimeQueueState } from "@/shared/api/portfolioTypes";
import { runtimeJobClaimPresentation, runtimeJobDetail, runtimeJobLabel, runtimeJobTimingLabel, runtimeQueueLabel } from "@/shared/lib/activityRuntimePresentation";

const failureStatuses = new Set(["failed", "failure", "denied", "cancelled"]);

export const RuntimeJobCard = ({ job, claimDiagnosis }: { job: RuntimeJob; claimDiagnosis?: RunnerClaimDiagnosis }) => {
  const conclusion = job.conclusion ?? job.status;
  const failed = job.queueState === "completed" && failureStatuses.has(conclusion);
  const label = job.queueState === "completed" && conclusion === "denied" ? "Geweigerd" : runtimeJobLabel(job);
  const metadata = [
    job.repository ? `Repo: ${job.repository}` : undefined,
    job.branch ? `Branch: ${job.branch}` : undefined,
    job.runnerName ? `Runner: ${job.runnerName}` : undefined,
  ].filter(Boolean).join(" · ");
  const progress = job.totalSteps > 0
    ? Math.max(0, Math.min(100, job.completedSteps / job.totalSteps * 100))
    : 0;
  const timing = runtimeJobTimingLabel(job);
  const claim = job.queueState === "runnable" ? runtimeJobClaimPresentation(claimDiagnosis) : undefined;

  return <a href={job.url} target="_blank" rel="noreferrer" className="block min-w-0 rounded-lg border p-3 transition hover:border-primary/40 hover:bg-muted/30">
    <div className="flex min-w-0 flex-col items-start gap-2 sm:flex-row sm:justify-between">
      <div className="min-w-0 flex-1">
        <p className="break-words font-medium [overflow-wrap:anywhere]">{job.name}</p>
        <p className="mt-1 break-words text-xs text-muted-foreground [overflow-wrap:anywhere]">{metadata || "Gitea Actions"}</p>
      </div>
      <Badge className="max-w-full shrink-0 self-start" variant={failed ? "destructive" : job.queueState === "running" ? "default" : "secondary"}>{label}</Badge>
    </div>
    <p className="mt-2 min-w-0 break-words text-xs text-muted-foreground [overflow-wrap:anywhere]">{runtimeJobDetail(job)}{job.totalSteps > 0 ? ` · ${job.completedSteps}/${job.totalSteps} stappen` : ""}{timing ? ` · ${timing}` : ""}</p>
    {claim ? <div aria-label="Dispatchdiagnose" className={`mt-2 min-w-0 rounded-md border p-2 text-xs [overflow-wrap:anywhere] ${claim.state === "polling-stalled" ? "border-amber-400 bg-amber-50/70 text-amber-950" : claim.state === "unknown" || claim.state === "label-blocked" ? "border-amber-300 bg-amber-50/50 text-amber-950" : "bg-muted/30 text-muted-foreground"}`}><p className="font-semibold">{claim.label}</p><p className="mt-1">{claim.detail}</p></div> : null}
    {job.labels?.length ? <div className="mt-2 flex min-w-0 flex-wrap gap-1" aria-label="Vereiste runnerlabels">{job.labels.map((label) => <Badge key={label} variant="outline" className="max-w-full whitespace-normal text-[10px] font-normal [overflow-wrap:anywhere]">{label}</Badge>)}</div> : null}
    {job.queueState === "running" && job.totalSteps > 0 ? <div className="mt-3 space-y-1">
      <Progress value={progress} className="h-1.5" aria-label={`Voortgang ${job.name}`} />
    </div> : null}
    <div className="mt-3 flex items-center justify-end gap-1 text-xs text-muted-foreground"><span>Open in Gitea</span><ExternalLink size={12} aria-hidden="true" /></div>
  </a>;
};

const laneIcons = {
  running: CircleDot,
  runnable: Clock3,
  "dependency-blocked": PauseCircle,
};

export const RuntimeJobLane = ({
  state,
  jobs,
  claimDiagnoses,
  defaultExpanded = false,
}: {
  state: Exclude<RuntimeQueueState, "completed">;
  jobs: RuntimeJob[];
  claimDiagnoses?: ReadonlyMap<number, RunnerClaimDiagnosis>;
  defaultExpanded?: boolean;
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);
  if (!jobs.length) return null;

  const Icon = laneIcons[state];
  const label = runtimeQueueLabel[state];
  return <section className="min-w-0" aria-label={`${label}, ${jobs.length} jobs`}>
    <details open={expanded} onToggle={(event) => setExpanded(event.currentTarget.open)} className="group min-w-0">
      <summary aria-label={`${label}, ${jobs.length} jobs`} className="flex min-w-0 cursor-pointer list-none flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-lg border bg-muted/20 px-3 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 flex-1 items-center gap-2 break-words text-sm font-semibold [overflow-wrap:anywhere]">
          <Icon size={15} className="shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>{label}</span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <Badge variant={state === "running" ? "default" : "outline"}>{jobs.length}</Badge>
          <ChevronDown size={15} className="shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
        </span>
      </summary>
      <div className="mt-2 min-w-0 space-y-2">{jobs.map((job) => <RuntimeJobCard key={job.id} job={job} claimDiagnosis={claimDiagnoses?.get(job.id)} />)}</div>
    </details>
  </section>;
};
