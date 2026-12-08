import { CheckCircle2, CircleAlert, RefreshCw } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";

export type RuntimeCapabilitySummaryItem = {
  label: string;
  state: "available" | "degraded" | "unavailable";
  detail: string;
};

const copy = {
  available: { label: "Beschikbaar", className: "text-emerald-700" },
  degraded: { label: "Beperkt", className: "text-amber-700" },
  unavailable: { label: "Niet beschikbaar", className: "text-destructive" },
} as const;

export const RuntimeCapabilitySummary = ({ capabilities, refreshing, onRefresh }: { capabilities: RuntimeCapabilitySummaryItem[]; refreshing?: boolean; onRefresh: () => void }) => {
  const unavailable = capabilities.filter((item) => item.state === "unavailable");
  const degraded = capabilities.filter((item) => item.state === "degraded");
  const healthy = unavailable.length === 0 && degraded.length === 0;
  const headline = healthy ? "ProjectBrain is operationeel" : unavailable.length ? "ProjectBrain is beperkt beschikbaar" : "ProjectBrain werkt, met aandachtspunten";
  const detail = healthy
    ? "De gecontroleerde kerncapaciteiten zijn beschikbaar. Technische bewijsdetails staan hieronder wanneer je ze nodig hebt."
    : unavailable.length
      ? `${unavailable.map((item) => item.label).join(", ")} ${unavailable.length === 1 ? "is" : "zijn"} niet bevestigd.`
      : `${degraded.map((item) => item.label).join(", ")} ${degraded.length === 1 ? "vraagt" : "vragen"} aandacht.`;

  return <Card className={healthy ? "border-emerald-300" : unavailable.length ? "border-destructive/40" : "border-amber-300"}>
    <CardHeader className="pb-3"><div className="flex flex-wrap items-start justify-between gap-3"><div><CardTitle className="flex items-center gap-2"><CheckCircle2 size={18} />{headline}</CardTitle><CardDescription className="mt-1 max-w-3xl">{detail}</CardDescription></div><Button size="sm" variant="outline" onClick={onRefresh} disabled={refreshing}><RefreshCw size={14} className={refreshing ? "mr-2 animate-spin" : "mr-2"} />Bijwerken</Button></div></CardHeader>
    <CardContent className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">{capabilities.map((capability) => <div key={capability.label} className="rounded-lg border px-3 py-2.5"><div className="flex items-center justify-between gap-2"><p className="text-sm font-semibold">{capability.label}</p><Badge variant={capability.state === "available" ? "secondary" : "outline"} className={copy[capability.state].className}>{copy[capability.state].label}</Badge></div><p className="mt-1 text-xs leading-5 text-muted-foreground">{capability.detail}</p></div>)}</CardContent>
  </Card>;
};
