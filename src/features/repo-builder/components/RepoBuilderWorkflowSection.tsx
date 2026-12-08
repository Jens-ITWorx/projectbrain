import type { ReactNode } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Badge, Button, Card, CardContent } from "@/components/ui";

type RepoBuilderWorkflowSectionProps = {
  id: string;
  title: string;
  description: string;
  status: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
};

export const RepoBuilderWorkflowSection = ({
  id,
  title,
  description,
  status,
  open,
  onToggle,
  children,
}: RepoBuilderWorkflowSectionProps) => (
  <section id={id} className="scroll-mt-24 space-y-3">
    <Card className={open ? "border-primary/30 bg-primary/5" : "bg-background"}>
      <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold">{title}</p>
            <Badge variant={status === "ready" ? "secondary" : "outline"}>{status}</Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        </div>
        <Button variant="outline" size="sm" onClick={onToggle}>
          {open ? <ChevronUp size={14} className="mr-2" /> : <ChevronDown size={14} className="mr-2" />}
          {open ? "Collapse" : "Open"}
        </Button>
      </CardContent>
    </Card>
    {open ? children : null}
  </section>
);
