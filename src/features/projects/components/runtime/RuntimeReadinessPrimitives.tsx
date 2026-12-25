import type { ElementType, ReactNode } from "react";
import { ClipboardCopy } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { cn } from "@/shared/lib/utils";
import { showSuccess } from "@/utils/toast";

export type RuntimeResource = {
  title: string;
  description: string;
  count: number;
  ready: boolean;
  error?: Error;
  icon: ElementType;
  phase: string;
};

export type RuntimeCommandCard = {
  title: string;
  description: string;
  command: string;
  expectedSignal?: string;
};

export const RuntimeStateBadge = ({ ok, label }: { ok: boolean; label: string }) => (
  <Badge variant={ok ? "default" : "secondary"} className="w-fit">
    {ok ? "Ready" : "Pending"} | {label}
  </Badge>
);

export const RuntimeResourceCard = ({ resource }: { resource: RuntimeResource }) => {
  const Icon = resource.icon;
  return (
    <Card>
      <CardHeader className="space-y-1">
        <CardTitle className="flex items-center gap-2 text-base"><Icon size={16} /> {resource.title}</CardTitle>
        <CardDescription>{resource.description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        <div className="flex flex-wrap items-center gap-2"><RuntimeStateBadge ok={resource.ready} label={`${resource.count} records`} /><Badge variant="outline">{resource.phase}</Badge></div>
        <p className="text-xs text-muted-foreground">{resource.error ? resource.error.message : resource.ready ? "Leesbaar via de asynchrone clientgrens." : "Wacht op gegevens of op de beschikbaarheid van de backend in echte modus."}</p>
      </CardContent>
    </Card>
  );
};

export const CommandBlock = ({ children, className }: { children: ReactNode; className?: string }) => (
  <pre tabIndex={0} aria-label="Scrollbare uitvoer van commando of bewijs" className={cn("max-w-full overflow-x-auto whitespace-pre-wrap break-words rounded-md bg-muted p-2 text-xs [overflow-wrap:anywhere]", className)}>{children}</pre>
);

export const InlineCommand = ({ children }: { children: ReactNode }) => <code className="break-words font-mono [overflow-wrap:anywhere]">{children}</code>;

const copyRuntimeCommand = async (command: string) => {
  try { await navigator.clipboard?.writeText(command); showSuccess("Commando gekopieerd"); }
  catch { showSuccess("Commando klaar; klembord niet beschikbaar"); }
};

export const CommandCard = ({ card }: { card: RuntimeCommandCard }) => (
  <div className="pb-tile min-w-0 p-3 text-sm">
    <div className="flex flex-col items-start gap-3 sm:flex-row sm:justify-between">
      <div className="min-w-0"><p className="font-semibold">{card.title}</p><p className="mt-1 text-xs leading-5 text-muted-foreground">{card.description}</p></div>
      <Button className="w-full sm:w-auto" variant="outline" size="sm" onClick={() => void copyRuntimeCommand(card.command)}><ClipboardCopy size={14} className="mr-2" />Commando kopiëren</Button>
    </div>
    <CommandBlock className="mt-3">{card.command}</CommandBlock>
    {card.expectedSignal ? <p className="mt-2 text-xs leading-5 text-info">{card.expectedSignal}</p> : null}
  </div>
);
