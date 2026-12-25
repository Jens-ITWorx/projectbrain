import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";

const getApprovalStateGuide = (pendingDescription: string) => [
  ["pending", pendingDescription],
  ["accepted", "De beoordelaar heeft goedgekeurd. Dit kan vastgestelde projectkennis worden."],
  ["edited", "De beoordelaar heeft de suggestie aangepast voordat die werd geaccepteerd."],
  ["merged", "De beoordelaar heeft dit samengevoegd met bestaande projectkennis."],
  ["converted", "De beoordelaar heeft dit omgezet in een concreet artefact, zoals een functie, taak of beslissing."],
  ["rejected", "De beoordelaar heeft dit uitgesloten van de vastgestelde projectkennis."],
] as const;

interface ReviewApprovalStateGuideProps {
  title: string;
  pendingDescription: string;
}

export const ReviewApprovalStateGuide = ({ title, pendingDescription }: ReviewApprovalStateGuideProps) => (
  <Card className="bg-warning/10">
    <CardHeader>
      <CardTitle>{title}</CardTitle>
      <CardDescription>
        Beoordelingen is de poort naar vastgestelde projectkennis. Gegenereerde, geïmporteerde of gesimuleerde items blijven suggesties totdat een beoordelaar ze expliciet accepteert, bewerkt, samenvoegt of omzet.
      </CardDescription>
    </CardHeader>
    <CardContent className="grid gap-2 md:grid-cols-3">
      {getApprovalStateGuide(pendingDescription).map(([state, detail]) => (
        <div key={state} className="pb-tile p-3 text-sm">
          <Badge variant={state === "rejected" ? "destructive" : state === "pending" ? "outline" : "secondary"}>{state}</Badge>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">{detail}</p>
        </div>
      ))}
    </CardContent>
  </Card>
);
