"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, Circle, ClipboardCopy, ListTodo, Plus, RefreshCcw, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { ConfirmActionButton } from "@/shared/components/ConfirmActionButton";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { showSuccess } from "@/utils/toast";
import { useOperationRuntime } from "../lib/operationRuntime";

type RuntimeTodoBoardProps = {
  projectId?: string;
  compact?: boolean;
};

type TodoFilter = "open" | "done" | "all";

const priorityOrder = { critical: 0, important: 1, normal: 2, low: 3 } as const;

const RuntimeTodoBoard = ({ projectId, compact = false }: RuntimeTodoBoardProps) => {
  const runtime = useOperationRuntime(projectId);
  const [filter, setFilter] = useState<TodoFilter>("open");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [markdownPreview, setMarkdownPreview] = useState("");

  const openTodos = runtime.todoItems.filter((item) => item.status !== "done");
  const doneTodos = runtime.todoItems.filter((item) => item.status === "done");
  const completion = runtime.todoItems.length ? Math.round((doneTodos.length / runtime.todoItems.length) * 100) : 0;

  const visibleTodos = useMemo(() => {
    const items = filter === "open" ? openTodos : filter === "done" ? doneTodos : runtime.todoItems;
    return [...items].sort((a, b) => {
      if (a.status !== b.status) return a.status === "todo" ? -1 : 1;
      return priorityOrder[a.priority] - priorityOrder[b.priority];
    });
  }, [doneTodos, filter, openTodos, runtime.todoItems]);

  const addManualTodo = () => {
    const item = runtime.addTodo({
      title,
      description,
      priority: "normal",
      source: "manual",
    });
    if (item) {
      setTitle("");
      setDescription("");
      showSuccess("Todo toegevoegd");
    }
  };

  const createReviewTodos = () => {
    const created = runtime.createTodosFromPendingReviews();
    showSuccess(created.length ? `${created.length} todo's uit Beoordelingen aangemaakt` : "Geen nieuwe openstaande beoordelingstodo's om aan te maken");
  };

  const copyMarkdown = async () => {
    const markdown = runtime.exportTodoMarkdown();
    setMarkdownPreview(markdown);
    try {
      await navigator.clipboard?.writeText(markdown);
      showSuccess("Todo-markdown gekopieerd");
    } catch {
      showSuccess("Todo-markdown voorbereid; klembord niet beschikbaar");
    }
  };

  return (
    <Card className="">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <ListTodo size={18} />
              Todobord van het systeem
            </CardTitle>
            <CardDescription>
              Vink concreet vervolgwerk af uit vastleggingen, beoordelingsbeslissingen, overdrachten en poorten.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge>{openTodos.length} open</Badge>
            <Badge variant="outline">{doneTodos.length} klaar</Badge>
            <Badge variant="secondary">{completion}% voltooid</Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className={`grid gap-3 ${compact ? "grid-cols-1" : "grid-cols-1 lg:grid-cols-[1fr_320px]"}`}>
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {(["open", "done", "all"] as TodoFilter[]).map((item) => (
                <Button key={item} size="sm" variant={filter === item ? "default" : "outline"} onClick={() => setFilter(item)}>
                  {item === "open" ? "Open" : item === "done" ? "Done" : "All"}
                </Button>
              ))}
              <Button size="sm" variant="outline" onClick={createReviewTodos}>
                <RefreshCcw size={14} className="mr-2" />
                Todo's maken uit beoordelingen
              </Button>
              <Button size="sm" variant="outline" onClick={copyMarkdown}>
                <ClipboardCopy size={14} className="mr-2" />
                Todo-markdown exporteren
              </Button>
            </div>

            <div className="space-y-2">
              {visibleTodos.length ? visibleTodos.map((todo) => (
                <div key={todo.id} className={`rounded-md border p-3 text-sm ${todo.status === "done" ? "bg-muted/40 text-muted-foreground" : "bg-background"}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <button
                      type="button"
                      className="flex min-w-0 flex-1 items-start gap-2 text-left"
                      onClick={() => runtime.toggleTodo(todo.id)}
                    >
                      {todo.status === "done" ? <CheckCircle2 size={17} className="mt-0.5 text-info" /> : <Circle size={17} className="mt-0.5 text-muted-foreground" />}
                      <span className="min-w-0">
                        <span className="block font-medium">{todo.title}</span>
                        <span className="mt-1 block text-xs text-muted-foreground">{todo.description}</span>
                      </span>
                    </button>
                    <div className="flex flex-wrap gap-2 sm:justify-end">
                      <Badge variant={todo.priority === "critical" ? "destructive" : todo.priority === "important" ? "default" : "outline"}>{todo.priority}</Badge>
                      <Badge variant="secondary">{todo.source}</Badge>
                      <ConfirmActionButton
                        title="Deze todo verwijderen?"
                        description="De todo verdwijnt van het lokale todobord. Logboekitems, beoordelingsitems en geschiedenis blijven beschikbaar."
                        confirmLabel="Todo verwijderen"
                        cancelLabel="Todo behouden"
                        onConfirm={() => runtime.removeTodo(todo.id)}
                        buttonProps={{ size: "icon", variant: "ghost", "aria-label": `Remove ${todo.title}` }}
                      >
                        <Trash2 size={14} />
                      </ConfirmActionButton>
                    </div>
                  </div>
                </div>
              )) : (
                <div className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
                  Geen todo's in dit filter. Maak er handmatig een of zet openstaande items uit Beoordelingen om in todo's.
                </div>
              )}
            </div>
          </div>

          {!compact ? (
            <div className="pb-tile space-y-3 p-3">
              <div>
                <p className="text-sm font-medium">Handmatige todo toevoegen</p>
                <p className="text-xs text-muted-foreground">Gebruik dit voor vervolgwerk dat nog nergens anders is vastgelegd.</p>
              </div>
              <Input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Titel van de todo" />
              <Textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Korte beschrijving" rows={3} />
              <Button size="sm" onClick={addManualTodo} disabled={!title.trim()}>
                <Plus size={14} className="mr-2" />
                Todo toevoegen
              </Button>
            </div>
          ) : null}
        </div>

        {markdownPreview ? (
          <div className="pb-tile p-3">
            <p className="text-sm font-medium">Voorbeeld van todo-markdown</p>
            <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded bg-background p-3 text-xs">{markdownPreview}</pre>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
};

export default RuntimeTodoBoard;
