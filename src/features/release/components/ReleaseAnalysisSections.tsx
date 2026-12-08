import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  CheckCircle2,
  ClipboardCheck,
  ClipboardCopy,
  Download,
  ExternalLink,
  Gauge,
  PackageCheck,
  Route as RouteIcon,
  ShieldAlert,
  TriangleAlert,
} from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { ReleaseOperatorStatusCard } from "@/features/release/components/ReleaseOperatorStatusCard";
import type { ReleaseCenterQualityScore } from "@/shared/lib/releaseCenterQuality";
import type { ReleaseOperatorChecklist } from "@/shared/lib/releaseOperatorChecklist";
import type { ReleaseRcGoNoGoSummary } from "@/shared/lib/releaseRcGoNoGo";

export type ReleaseFlowItem = {
  id: string;
  label: string;
  summary: string;
  badge: string;
  route: string;
  action: string;
};

type ReleaseAnalysisOverviewProps = {
  projectId: string;
  checklist: ReleaseOperatorChecklist;
  qualityScore: ReleaseCenterQualityScore;
  rcGoNoGo: ReleaseRcGoNoGoSummary;
  flowItems: ReleaseFlowItem[];
  releaseEvidenceCount: number;
  operatorProofCount: number;
  smokeProofCount: number;
  reviewRecordCount: number;
  readyRequiredItemCount: number;
  requiredItemCount: number;
  savedArchiveCount: number;
  latestArchiveFilename?: string;
  providedBuildMetadata: number;
  totalBuildMetadata: number;
  readinessProofLabel: string;
  onSaveArchive: () => void;
  onCopyArchive: () => void;
  onDownloadArchive: () => void;
};

const checklistVariant = (status: string): "default" | "secondary" | "destructive" | "outline" => {
  if (status === "done" || status === "tag-ready") return "secondary";
  if (status === "blocked") return "destructive";
  return "default";
};

const qualityVariant = (status: string): "default" | "secondary" | "destructive" | "outline" => {
  if (status === "ready") return "secondary";
  if (status === "blocked") return "destructive";
  return "default";
};

export const ReleaseAnalysisOverview = ({
  projectId,
  checklist,
  qualityScore,
  rcGoNoGo,
  flowItems,
  releaseEvidenceCount,
  operatorProofCount,
  smokeProofCount,
  reviewRecordCount,
  readyRequiredItemCount,
  requiredItemCount,
  savedArchiveCount,
  latestArchiveFilename,
  providedBuildMetadata,
  totalBuildMetadata,
  readinessProofLabel,
  onSaveArchive,
  onCopyArchive,
  onDownloadArchive,
}: ReleaseAnalysisOverviewProps) => (
  <>
    <ReleaseOperatorStatusCard
      id="release-operator-status"
      checklist={checklist}
      releaseQualityPercentage={qualityScore.percentage}
      rcVerdictLabel={rcGoNoGo.label}
      rcSummary={rcGoNoGo.summary}
      proofRecordCount={releaseEvidenceCount}
      operatorProofCount={operatorProofCount}
      smokeProofCount={smokeProofCount}
      buildMetadataProvided={providedBuildMetadata}
      buildMetadataTotal={totalBuildMetadata}
      readinessProofLabel={readinessProofLabel}
      releaseCenterRoute={`/projects/${projectId}/runtime#release-evidence`}
      releaseCenterLabel="Runtime evidence"
      descriptionSuffix="This is the release cockpit summary before the detailed verdict, archive and proof sections below."
    />

    <Card id="release-flow-map" className="scroll-mt-24">
      <CardHeader>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2"><RouteIcon size={18} /> Release flow map</CardTitle>
            <CardDescription>
              Follow these four steps in order. The detailed sections below remain available, but this map is the intended operating path.
            </CardDescription>
          </div>
          <Badge variant="outline">Operator path</Badge>
        </div>
      </CardHeader>
      <CardContent className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {flowItems.map((item) => (
          <Link key={item.id} to={item.route} className="rounded-lg border bg-background p-3 text-sm transition hover:border-primary/50">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="font-semibold">{item.label}</p>
              <Badge variant={item.badge === "clear" ? "secondary" : item.badge === "Do not tag" || item.badge === "blocked" ? "destructive" : "default"}>
                {item.badge}
              </Badge>
            </div>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">{item.summary}</p>
            <p className="mt-2 text-xs font-medium text-primary">{item.action}</p>
          </Link>
        ))}
      </CardContent>
    </Card>

    <Card id="release-decision-details" className={rcGoNoGo.decision === "blocked" ? "scroll-mt-24 border-l-4 border-l-destructive bg-destructive/5" : rcGoNoGo.decision === "hold" ? "scroll-mt-24 border-l-4 border-l-amber-500 bg-amber-500/5" : "scroll-mt-24 border-l-4 border-l-emerald-500 bg-emerald-500/5"}>
      <CardHeader>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={rcGoNoGo.decision === "blocked" ? "destructive" : rcGoNoGo.decision === "hold" ? "default" : "secondary"}>
                {rcGoNoGo.label}
              </Badge>
              <Badge variant="outline">{rcGoNoGo.acceptedReviews}/{rcGoNoGo.requiredProof} accepted reviews</Badge>
              <Badge variant="outline">{readyRequiredItemCount}/{requiredItemCount} proof categories ready</Badge>
            </div>
            <CardTitle className="mt-3 flex items-center gap-2">
              {rcGoNoGo.decision === "go" ? <CheckCircle2 size={20} /> : rcGoNoGo.decision === "hold" ? <TriangleAlert size={20} /> : <ShieldAlert size={20} />}
              Final RC decision
            </CardTitle>
            <CardDescription className="mt-1 max-w-3xl">{rcGoNoGo.summary}</CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={onSaveArchive}>
              <PackageCheck size={14} className="mr-2" /> Save archive snapshot
            </Button>
            <Button size="sm" variant="outline" onClick={onCopyArchive}>
              <ClipboardCopy size={14} className="mr-2" /> Copy archive
            </Button>
            <Button size="sm" variant="outline" onClick={onDownloadArchive}>
              <Download size={14} className="mr-2" /> Download archive
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="grid gap-3 md:grid-cols-4">
        <div className="rounded-md border bg-background p-3">
          <p className="text-xs text-muted-foreground">Release evidence</p>
          <p className="text-2xl font-semibold">{releaseEvidenceCount}</p>
          <p className="text-xs text-muted-foreground">{operatorProofCount} operator / {smokeProofCount} smoke</p>
        </div>
        <div className="rounded-md border bg-background p-3">
          <p className="text-xs text-muted-foreground">Review records</p>
          <p className="text-2xl font-semibold">{reviewRecordCount}</p>
          <p className="text-xs text-muted-foreground">{rcGoNoGo.reviewedRequiredProof} required proof reviewed</p>
        </div>
        <div className="rounded-md border bg-background p-3">
          <p className="text-xs text-muted-foreground">Saved archives</p>
          <p className="text-2xl font-semibold">{savedArchiveCount}</p>
          <p className="truncate text-xs text-muted-foreground">{latestArchiveFilename ?? "No saved snapshot yet"}</p>
        </div>
        <div className="rounded-md border bg-background p-3">
          <p className="text-xs text-muted-foreground">Build metadata</p>
          <p className="text-2xl font-semibold">{providedBuildMetadata}/{totalBuildMetadata}</p>
          <p className="text-xs text-muted-foreground">Release tag, commit, branch, build time, source</p>
        </div>
      </CardContent>
    </Card>

    <Card id="release-operator-checklist" className="scroll-mt-24">
      <CardHeader>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={checklistVariant(checklist.status)}>{checklist.label}</Badge>
              <Badge variant="outline">{checklist.doneCount}/{checklist.totalCount} complete</Badge>
            </div>
            <CardTitle className="mt-3 flex items-center gap-2"><ClipboardCheck size={18} /> Detailed release checklist</CardTitle>
            <CardDescription className="mt-1 max-w-3xl">
              Item-level checklist behind the top operator status. Use this section when you need the full proof, archive, metadata and review breakdown.
            </CardDescription>
          </div>
          <Button variant="outline" asChild>
            <a href="#release-flow-map">
              <ArrowUpRight size={14} className="mr-2" /> Back to flow map
            </a>
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {checklist.items.map((item) => (
            <div key={item.id} className="rounded-lg border bg-background p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="font-semibold">{item.label}</p>
                <Badge variant={checklistVariant(item.status)}>{item.status}</Badge>
              </div>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">{item.summary}</p>
              <p className="mt-1 text-xs font-medium text-primary">{item.targetHint}</p>
              <Button className="mt-3" size="sm" variant={item.status === "done" ? "outline" : "default"} asChild>
                <Link to={item.route}>
                  <ExternalLink size={14} className="mr-2" /> {item.ctaLabel}
                </Link>
              </Button>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  </>
);

type ReleaseQualityScoreCardProps = {
  qualityScore: ReleaseCenterQualityScore;
};

export const ReleaseQualityScoreCard = ({ qualityScore }: ReleaseQualityScoreCardProps) => (
  <Card id="release-quality-score" className="scroll-mt-24">
    <CardHeader>
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2"><Gauge size={18} /> Release quality score</CardTitle>
          <CardDescription>{qualityScore.summary}</CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={qualityVariant(qualityScore.status)}>{qualityScore.label}</Badge>
          <Badge variant="outline">{qualityScore.score}/{qualityScore.maxScore}</Badge>
        </div>
      </div>
    </CardHeader>
    <CardContent className="space-y-4">
      <div>
        <div className="flex items-end justify-between gap-3">
          <p className="text-4xl font-semibold">{qualityScore.percentage}%</p>
          <p className="pb-1 text-xs text-muted-foreground">Weighted release quality across proof, review, archives, metadata and blockers.</p>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
          <div
            className={qualityScore.status === "ready" ? "h-full bg-emerald-500" : qualityScore.status === "watch" ? "h-full bg-amber-500" : "h-full bg-destructive"}
            style={{ width: `${qualityScore.percentage}%` }}
          />
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
        {qualityScore.dimensions.map((dimension) => (
          <div key={dimension.id} className="rounded-lg border bg-background p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="font-semibold">{dimension.label}</p>
              <Badge variant={qualityVariant(dimension.status)}>{dimension.score}/{dimension.maxScore}</Badge>
            </div>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">{dimension.detail}</p>
          </div>
        ))}
      </div>
    </CardContent>
  </Card>
);
