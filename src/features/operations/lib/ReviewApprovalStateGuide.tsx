import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";

const getApprovalStateGuide = (pendingDescription: string) => [
  ["pending", pendingDescription],
  ["accepted", "Reviewer approved. It can become accepted truth."],
  ["edited", "Reviewer changed the suggestion before accepting it."],
  ["merged", "Reviewer merged it into existing project knowledge."],
  ["converted", "Reviewer converted it into a concrete artifact such as feature, task or decision."],
  ["rejected", "Reviewer excluded it from project truth."],
] as const;

interface ReviewApprovalStateGuideProps {
  title: string;
  pendingDescription: string;
}

export const ReviewApprovalStateGuide = ({ title, pendingDescription }: ReviewApprovalStateGuideProps) => (
  <Card className="border-l-4 border-l-amber-500">
    <CardHeader>
      <CardTitle>{title}</CardTitle>
      <CardDescription>
        Review Queue is the truth gate. Generated, imported or simulated items stay suggestions until a reviewer explicitly accepts, edits, merges or converts them.
      </CardDescription>
    </CardHeader>
    <CardContent className="grid gap-2 md:grid-cols-3">
      {getApprovalStateGuide(pendingDescription).map(([state, detail]) => (
        <div key={state} className="rounded-md border bg-background p-3 text-sm">
          <Badge variant={state === "rejected" ? "destructive" : state === "pending" ? "outline" : "secondary"}>{state}</Badge>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">{detail}</p>
        </div>
      ))}
    </CardContent>
  </Card>
);
