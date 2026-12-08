import * as React from "react";
import { ArrowDown, ArrowUp, GripVertical, LockKeyhole } from "lucide-react";
import { Badge, Button } from "@/components/ui";
import type { AutoModeItem } from "@/shared/api/autonomyApi";

export type SortableQueueEntry = {
  item: AutoModeItem;
  phaseTitle: string;
  blockedReason?: string;
};

export const SortableWorkQueue = ({
  entries,
  saving,
  manualOrdering,
  onReorder,
  onReset,
}: {
  entries: SortableQueueEntry[];
  saving: boolean;
  manualOrdering: boolean;
  onReorder: (itemIds: string[]) => void;
  onReset: () => void;
}) => {
  const [draggedId, setDraggedId] = React.useState<string>();
  const [dragOverId, setDragOverId] = React.useState<string>();

  const move = React.useCallback((itemId: string, targetIndex: number) => {
    const currentIndex = entries.findIndex((entry) => entry.item.id === itemId);
    if (currentIndex < 0 || targetIndex < 0 || targetIndex >= entries.length || currentIndex === targetIndex || saving) return;
    const ids = entries.map((entry) => entry.item.id);
    const [moved] = ids.splice(currentIndex, 1);
    ids.splice(targetIndex, 0, moved);
    onReorder(ids);
  }, [entries, onReorder, saving]);

  if (!entries.length) {
    return <div className="rounded-lg border border-dashed bg-muted/20 p-3 text-sm text-muted-foreground">Geen pending committed werk om te prioriteren.</div>;
  }

  return <section className="space-y-2" aria-labelledby="auto-queue-order-heading">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div>
        <h3 id="auto-queue-order-heading" className="text-sm font-semibold">Uitvoeringsvolgorde</h3>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">{manualOrdering ? "Dit is de expliciete uitvoeringsvolgorde voor pending werk; dependencies blijven altijd een harde grens." : "Dit toont de roadmapvolgorde. ProjectBrain kiest automatisch de beste veilige volgende stap; sleep een item om een expliciete volgorde vast te leggen."}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {manualOrdering ? <Button type="button" variant="outline" size="sm" disabled={saving} onClick={onReset}>Automatische volgorde herstellen</Button> : null}
        <Badge variant={saving ? "secondary" : manualOrdering ? "secondary" : "outline"}>{saving ? "Opslaan…" : manualOrdering ? "Handmatige volgorde" : `${entries.length} in wachtrij`}</Badge>
      </div>
    </div>
    <div className="space-y-2">
      {entries.map((entry, index) => {
        const isDragged = draggedId === entry.item.id;
        const isOver = dragOverId === entry.item.id && draggedId !== entry.item.id;
        return <div
          key={entry.item.id}
          onDragOver={(event) => {
            if (!draggedId || saving) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = "move";
            setDragOverId(entry.item.id);
          }}
          onDrop={(event) => {
            event.preventDefault();
            if (!draggedId || saving) return;
            move(draggedId, index);
            setDraggedId(undefined);
            setDragOverId(undefined);
          }}
          className={`flex min-w-0 items-center gap-2 rounded-lg border bg-background p-2 transition ${isDragged ? "opacity-50" : ""} ${isOver ? "border-primary ring-1 ring-primary/30" : ""}`}
        >
          <button
            type="button"
            draggable={!saving}
            disabled={saving}
            onDragStart={(event) => {
              setDraggedId(entry.item.id);
              event.dataTransfer.effectAllowed = "move";
              event.dataTransfer.setData("text/plain", entry.item.id);
            }}
            onDragEnd={() => { setDraggedId(undefined); setDragOverId(undefined); }}
            className="flex h-9 w-9 shrink-0 cursor-grab items-center justify-center rounded-md text-muted-foreground outline-none transition hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 active:cursor-grabbing"
            aria-label={`Versleep ${entry.item.title}`}
            title="Vastnemen en verslepen"
          >
            <GripVertical className="h-4 w-4" />
          </button>
          <span className="w-6 shrink-0 text-center text-xs font-semibold tabular-nums text-muted-foreground">{index + 1}</span>
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <p className="min-w-0 break-words text-sm font-medium [overflow-wrap:anywhere]">{entry.item.title}</p>
              {entry.blockedReason ? <Badge variant="outline" className="gap-1 text-[10px]"><LockKeyhole className="h-3 w-3" />{entry.blockedReason}</Badge> : null}
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">{entry.phaseTitle}{entry.item.source ? ` · ${entry.item.source.replaceAll("_", " ")}` : ""}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button type="button" variant="ghost" size="icon" disabled={saving || index === 0} onClick={() => move(entry.item.id, index - 1)} aria-label={`${entry.item.title} omhoog`} title="Omhoog"><ArrowUp className="h-4 w-4" /></Button>
            <Button type="button" variant="ghost" size="icon" disabled={saving || index === entries.length - 1} onClick={() => move(entry.item.id, index + 1)} aria-label={`${entry.item.title} omlaag`} title="Omlaag"><ArrowDown className="h-4 w-4" /></Button>
          </div>
        </div>;
      })}
    </div>
  </section>;
};
