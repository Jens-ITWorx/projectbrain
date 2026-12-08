import { ArrowRight, HelpCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import type { ProjectWorkDiagnosis } from "@/shared/lib/projectWorkState";

type WhyNothingHappeningProps = {
  diagnosis: ProjectWorkDiagnosis;
};

const toneClass: Record<ProjectWorkDiagnosis["severity"], string> = {
  info: "border-slate-200 bg-slate-50/60",
  warning: "border-amber-300 bg-amber-50/60",
  critical: "border-destructive/40 bg-destructive/5",
};

export const WhyNothingHappening = ({ diagnosis }: WhyNothingHappeningProps) => (
  <details className={`rounded-lg border ${toneClass[diagnosis.severity]}`}>
    <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 p-3 text-sm font-medium">
      <HelpCircle size={16} className="text-muted-foreground" aria-hidden="true" />
      <span>Waarom gebeurt er niets?</span>
      <span className="font-normal text-muted-foreground">{diagnosis.title}</span>
    </summary>
    <div className="border-t border-inherit px-3 pb-3 pt-2">
      <p className="text-sm leading-6 text-muted-foreground">{diagnosis.detail}</p>
      {diagnosis.actionRoute && diagnosis.actionLabel ? (
        <Button asChild className="mt-3" size="sm" variant="outline">
          <Link to={diagnosis.actionRoute}>
            {diagnosis.actionLabel}
            <ArrowRight size={13} />
          </Link>
        </Button>
      ) : null}
    </div>
  </details>
);
