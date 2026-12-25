import { valueLabel } from "@/shared/lib/valueLabels";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ReviewActionClarity, ReviewDecisionReceiptAction } from "@/shared/lib/reviewDecisionReceipt";

const reviewActionLabels: Record<ReviewDecisionReceiptAction, string> = {
  Accept: "Accepteren",
  Edit: "Bewerken",
  Reject: "Afwijzen",
  Merge: "Samenvoegen",
  Convert: "Omzetten",
};

type ReviewActionPanelProps = {
  actionClarity: ReviewActionClarity[];
  activeActionClarity: ReviewActionClarity;
  actionInFlight: boolean;
  isRealMode: boolean;
  selectedAction: ReviewDecisionReceiptAction;
  selectedReviewIsFinal: boolean;
  onApply: () => void;
  onOpenHistory: () => void;
  onSelectAction: (action: ReviewDecisionReceiptAction) => void;
};

export const ReviewActionPanel = ({
  actionClarity,
  activeActionClarity,
  actionInFlight,
  isRealMode,
  selectedAction,
  selectedReviewIsFinal,
  onApply,
  onOpenHistory,
  onSelectAction,
}: ReviewActionPanelProps) => (
  <div id="review-action-panel" className="pb-tile scroll-mt-24 space-y-3 p-3">
    <div className="flex items-start justify-between gap-2">
      <div>
        <p className="text-sm font-semibold">Kies je beslissing</p>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          Bekijk de impact van één actie en pas ze daarna bewust toe.
        </p>
      </div>
      <Badge variant={isRealMode ? "default" : "outline"}>
        {isRealMode ? "live backend" : "lokale modus"}
      </Badge>
    </div>
    <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:grid lg:grid-cols-2 lg:overflow-visible lg:pb-0">
      {actionClarity.map((clarity) => (
        <Button
          key={clarity.action}
          size="sm"
          variant="outline"
          aria-pressed={selectedAction === clarity.action}
          className={selectedAction === clarity.action ? "shrink-0 !border-foreground bg-accent" : "shrink-0 text-muted-foreground"}
          disabled={selectedReviewIsFinal || actionInFlight}
          onClick={() => onSelectAction(clarity.action)}
        >
          {reviewActionLabels[clarity.action]}
        </Button>
      ))}
    </div>
    <div className="pb-tile p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium">{reviewActionLabels[activeActionClarity.action]}</p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">{activeActionClarity.outcome}</p>
        </div>
        <Badge
          variant={
            activeActionClarity.riskLevel === "high"
              ? "destructive"
              : activeActionClarity.riskLevel === "medium"
                ? "default"
                : "secondary"
          }
        >
          risico: {valueLabel(activeActionClarity.riskLevel)}
        </Badge>
      </div>
      <details className="mt-3 rounded-md bg-muted/40 p-2 text-xs text-muted-foreground">
        <summary className="cursor-pointer font-medium text-foreground">Impact bekijken</summary>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <p><span className="font-medium text-foreground">Projectkennis:</span> {activeActionClarity.truthImpact}</p>
          <p><span className="font-medium text-foreground">Bewijsstuk:</span> {activeActionClarity.receiptImpact}</p>
          <p><span className="font-medium text-foreground">Geschiedenis:</span> {activeActionClarity.historyImpact}</p>
          <p><span className="font-medium text-foreground">Modus:</span> {activeActionClarity.persistence}</p>
        </div>
        <p className="mt-2 leading-5">
          {activeActionClarity.requiresInput ? `${activeActionClarity.requiresInput}: controleer het veld hieronder. ` : ""}
          {activeActionClarity.warning}
        </p>
      </details>
    </div>
    <div className="flex flex-wrap gap-2 rounded-xl border bg-background/95 p-2 shadow-sm backdrop-blur">
      <Button
        size="sm"
        data-page-primary="true"
        disabled={selectedReviewIsFinal || actionInFlight}
        onClick={onApply}
      >
        {actionInFlight ? "Bezig met toepassen…" : reviewActionLabels[selectedAction]}
      </Button>
      <Button size="sm" variant="outline" onClick={onOpenHistory}>
        Geschiedenis bekijken
      </Button>
    </div>
    <details className="pb-tile p-3 text-xs text-muted-foreground">
      <summary className="cursor-pointer text-sm font-medium text-foreground">Alle acties vergelijken</summary>
      <div className="mt-3 space-y-2">
        {actionClarity.map((clarity) => (
          <div key={clarity.action} className="rounded-md bg-muted/30 p-2">
            <p className="font-medium text-foreground">{reviewActionLabels[clarity.action]}</p>
            <p className="mt-1 leading-5">{clarity.outcome}</p>
          </div>
        ))}
      </div>
    </details>
  </div>
);
