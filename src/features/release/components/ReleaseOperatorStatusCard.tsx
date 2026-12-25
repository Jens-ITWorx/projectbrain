"use client";

import { Link } from "react-router-dom";
import { ClipboardCheck, ClipboardCopy, Flag, ShieldCheck } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import type { ReleaseOperatorChecklist } from "@/shared/lib/releaseOperatorChecklist";
import { showSuccess } from "@/utils/toast";

type ReleaseOperatorStatusCardProps = {
  id?: string;
  checklist: ReleaseOperatorChecklist;
  releaseQualityPercentage: number;
  rcVerdictLabel: string;
  rcSummary: string;
  proofRecordCount: number;
  operatorProofCount: number;
  smokeProofCount: number;
  buildMetadataProvided: number;
  buildMetadataTotal: number;
  readinessProofLabel: string;
  releaseCenterRoute: string;
  releaseCenterLabel?: string;
  descriptionSuffix: string;
  compact?: boolean;
};

const checklistVariant = (status: ReleaseOperatorChecklist["status"]): "default" | "secondary" | "destructive" => {
  if (status === "tag-ready") return "secondary";
  if (status === "blocked") return "destructive";
  return "default";
};

const itemVariant = (status: ReleaseOperatorChecklist["items"][number]["status"]): "default" | "secondary" | "destructive" => {
  if (status === "done") return "secondary";
  if (status === "blocked") return "destructive";
  return "default";
};

const copyCommand = async (command: string) => {
  try {
    await navigator.clipboard?.writeText(command);
    showSuccess("Commando gekopieerd");
  } catch {
    showSuccess("Commando klaar; klembord niet beschikbaar");
  }
};

export const ReleaseOperatorStatusCard = ({
  id = "operator-status",
  checklist,
  releaseQualityPercentage,
  rcVerdictLabel,
  rcSummary,
  proofRecordCount,
  operatorProofCount,
  smokeProofCount,
  buildMetadataProvided,
  buildMetadataTotal,
  readinessProofLabel,
  releaseCenterRoute,
  releaseCenterLabel = "Releasecentrum",
  descriptionSuffix,
  compact = false,
}: ReleaseOperatorStatusCardProps) => (
  <Card id={id} className="scroll-mt-24">
    <CardHeader>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={checklistVariant(checklist.status)}>{checklist.label}</Badge>
            <Badge variant="outline">{checklist.doneCount}/{checklist.totalCount} checklistitems</Badge>
            <Badge variant="outline">{releaseQualityPercentage}% releasekwaliteit</Badge>
          </div>
          <CardTitle className="mt-3 flex items-center gap-2">
            <ShieldCheck size={18} /> Operatorstatus van de release
          </CardTitle>
          <CardDescription className="mt-1 max-w-3xl">
            {checklist.summary} {descriptionSuffix}
          </CardDescription>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" asChild>
            <Link to={checklist.nextItem.route}>
              <Flag size={14} className="mr-2" /> {checklist.nextItem.ctaLabel}
            </Link>
          </Button>
          <Button size="sm" variant="outline" asChild>
            <Link to={releaseCenterRoute}>
              <ClipboardCheck size={14} className="mr-2" /> {releaseCenterLabel}
            </Link>
          </Button>
        </div>
      </div>
    </CardHeader>
    <CardContent className="space-y-4">
      <div className="pb-tile p-3">
        <p className="text-sm font-semibold">Volgende actie voor de operator: {checklist.nextItem.label}</p>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">{checklist.nextItem.summary}</p>
        <p className="mt-1 text-xs font-medium text-primary">{checklist.nextItem.targetHint}</p>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <div className="pb-tile p-3">
          <p className="text-xs text-muted-foreground">Oordeel over de RC</p>
          <p className="mt-1 text-lg font-semibold">{rcVerdictLabel}</p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">{rcSummary}</p>
        </div>
        <div className="pb-tile p-3">
          <p className="text-xs text-muted-foreground">Bewijsstatus</p>
          <p className="mt-1 text-lg font-semibold">{proofRecordCount} records</p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            {operatorProofCount} operatorbewijs / {smokeProofCount} smokebewijs.
          </p>
        </div>
        <div className="pb-tile p-3">
          <p className="text-xs text-muted-foreground">Build-identiteit</p>
          <p className="mt-1 text-lg font-semibold">{buildMetadataProvided}/{buildMetadataTotal}</p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">{readinessProofLabel}.</p>
        </div>
      </div>
      {!compact ? (
        <>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {checklist.items.map((item) => (
              <Link key={item.id} to={item.route} className="rounded-lg border bg-background p-3 text-sm transition hover:border-primary/50">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="font-semibold">{item.label}</p>
                  <Badge variant={itemVariant(item.status)}>{item.status}</Badge>
                </div>
                <p className="mt-2 text-xs leading-5 text-muted-foreground">{item.summary}</p>
              </Link>
            ))}
          </div>
          <div className="pb-tile p-3">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <p className="font-semibold">Snelkoppelingen voor commando's</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  Kopieer de lokale commando's die het releasepad bewijzen. ProjectBrain tagt, pusht of rolt niet automatisch terug.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => copyCommand("pnpm run release:tag-gate")}>
                  <ClipboardCopy size={14} className="mr-2" /> Tagpoort
                </Button>
                <Button size="sm" variant="outline" onClick={() => copyCommand("pnpm run release:rollback-drill")}>
                  <ClipboardCopy size={14} className="mr-2" /> Rollback-oefening
                </Button>
                <Button size="sm" variant="outline" onClick={() => copyCommand("pnpm run release:user-notes")}>
                  <ClipboardCopy size={14} className="mr-2" /> Gebruikersnotities
                </Button>
              </div>
            </div>
          </div>
        </>
      ) : null}
    </CardContent>
  </Card>
);
