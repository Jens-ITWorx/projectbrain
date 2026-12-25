"use client";

import { valueLabel } from "@/shared/lib/valueLabels";
import { getUserFacingError } from "@/shared/lib/userFacingError";
import React from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Plus, Search, Calendar, Layers } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { showError, showSuccess } from "@/utils/toast";
import { useProject } from "@/shared/contexts/ProjectContext";
import { PageHeader } from "@/components/ui/PageHeader";
import { analyzeWorkGraph } from "@/shared/lib/workGraph";
import { appendProjectTask, filterTaskQueue } from "@/shared/lib/taskQueue";
import type { Task } from "@/shared/lib/model";

const Tasks = () => {
  const { projectId } = useParams();
  const { projects, projectDataMode, updateProject } = useProject();
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.get("q") ?? "";
  const readiness = searchParams.get("readiness") ?? "all";
  const setFilter = (name: string, value: string) => setSearchParams((previous) => {
    const next = new URLSearchParams(previous);
    if (!value || value === "all") next.delete(name); else next.set(name, value);
    return next;
  }, { replace: true });
  const isLive = projectDataMode === "real";
  const project = projects.find(p => p.id === projectId);
  const allTasks = React.useMemo(
    () => project?.featureGroups.flatMap((group) => group.features).flatMap((feature) => feature.tasks) ?? [],
    [project],
  );
  const workGraph = React.useMemo(() => analyzeWorkGraph(allTasks), [allTasks]);
  const readinessById = React.useMemo(
    () => new Map(workGraph.items.map((item) => [item.task.id, item])),
    [workGraph.items],
  );

  const [isDialogOpen, setIsDialogOpen] = React.useState(false);
  const [featureId, setFeatureId] = React.useState("");
  const [priority, setPriority] = React.useState<Task["priority"]>("Medium");
  const visibleTasks = filterTaskQueue(workGraph.items, query, readiness).map((item) => item.task);
  React.useEffect(() => { setIsDialogOpen(false); setFeatureId(""); }, [projectId]);

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || isLive) return;
    const form = new FormData(e.currentTarget as HTMLFormElement);
    try {
      updateProject(appendProjectTask(project, featureId, {
        id: `task-${crypto.randomUUID()}`, title: String(form.get("title") ?? ""),
        priority, status: "Todo", dueDate: String(form.get("due") ?? ""), feature: "",
      }));
      showSuccess("Taak toegevoegd aan lokale werkruimte");
      setIsDialogOpen(false);
    } catch (error) { showError(getUserFacingError(error, "Taak maken mislukt")); }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Taken"
        subtitle={`${workGraph.ready.length} klaar · ${workGraph.items.filter((item) => item.readiness === "blocked").length} geblokkeerd · werkwachtrij op basis van afhankelijkheden.`}
        actions={
          isLive ? <Button asChild><Link to={`/projects/${projectId}/capture`}>Werk vastleggen voor beoordeling</Link></Button> : <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2" disabled={!project?.featureGroups.some((group) => group.features.length)}>
                <Plus size={16} />
                Nieuwe taak
              </Button>
            </DialogTrigger>
            <DialogContent>
              <form onSubmit={handleAddTask}>
                <DialogHeader>
                  <DialogTitle>Nieuwe taak maken</DialogTitle>
                  <DialogDescription>
                    Voeg een nieuwe taak toe en koppel die aan een specifieke functie.
                  </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                  <div className="grid gap-2">
                    <Label htmlFor="title">Titel van de taak</Label>
                    <Input id="title" name="title" placeholder="bv. Loginomleiding herstellen" required maxLength={240} />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="feature">Gekoppelde functie</Label>
                    <Select value={featureId} onValueChange={setFeatureId} required>
                      <SelectTrigger id="feature" aria-label="Gekoppelde functie">
                        <SelectValue placeholder="Kies een functie" />
                      </SelectTrigger>
                      <SelectContent>
                        {project?.featureGroups.flatMap(g => g.features).map(f => (
                          <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="grid gap-2">
                      <Label htmlFor="priority">Prioriteit</Label>
                      <Select value={priority} onValueChange={(value) => setPriority(value as Task["priority"])}>
                        <SelectTrigger id="priority" aria-label="Prioriteit">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Low">Laag</SelectItem>
                          <SelectItem value="Medium">Middel</SelectItem>
                          <SelectItem value="High">Hoog</SelectItem>
                          <SelectItem value="Critical">Critical</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="due">Deadline</Label>
                      <Input id="due" name="due" type="date" />
                    </div>
                  </div>
                </div>
                <DialogFooter>
                  <Button type="submit">Taak maken</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        }
      />

      {isLive && <p className="text-sm text-muted-foreground">Functietaken zijn in livemodus alleen-lezen. Leg nieuw werk vast voor beoordeling via de databasegedragen vastlegflow.</p>}
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="relative flex-1">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
            size={16}
          />
          <Input aria-label="Taken zoeken" placeholder="Zoek op titel, functie, prioriteit..." className="pl-10" value={query} onChange={(event) => setFilter("q", event.target.value)} />
        </div>
        <Select value={readiness} onValueChange={(value) => setFilter("readiness", value)}>
          <SelectTrigger aria-label="Filteren op gereedheid" className="sm:w-48"><SelectValue /></SelectTrigger>
          <SelectContent>{["all", "ready", "claimed", "blocked", "done", "invalid"].map((value) => <SelectItem key={value} value={value}>{value === "all" ? "Alle gereedheidsstatussen" : value}</SelectItem>)}</SelectContent>
        </Select>
        {(query || readiness !== "all") && <Button variant="outline" onClick={() => setSearchParams((previous) => { const next = new URLSearchParams(previous); next.delete("q"); next.delete("readiness"); return next; }, { replace: true })}>Filters wissen</Button>}
      </div>
      <p role="status" className="text-sm text-muted-foreground">{visibleTasks.length} van {allTasks.length} taken</p>

      <div className="border rounded-lg overflow-x-auto bg-card" role="region" aria-label="Takenwachtrij" tabIndex={0}>
        <div className="min-w-[850px]">
        <div className="grid grid-cols-[40px_1fr_150px_100px_100px_100px_50px] gap-4 p-4 border-b bg-muted/30 text-xs font-semibold text-muted-foreground">
          <div />
          <div>Taak</div>
          <div>Functie</div>
          <div>Status</div>
          <div>Gereedheid</div>
          <div>Deadline</div>
          <div>Prioriteit</div>
        </div>
        <div className="divide-y">
          {visibleTasks.map((task) => (
            <div
              key={task.id}
              className="grid grid-cols-[40px_1fr_150px_100px_100px_100px_50px] gap-4 p-4 items-center hover:bg-muted/20 transition-colors"
            >
              <Checkbox aria-label={`Markeer ${task.title} als klaar`} checked={task.status === "Done"} disabled={isLive} onCheckedChange={(checked) => {
                if (!project || isLive) return;
                updateProject({ ...project, featureGroups: project.featureGroups.map((group) => ({ ...group, features: group.features.map((feature) => ({ ...feature, tasks: feature.tasks.map((item) => item.id === task.id ? { ...item, status: checked === true ? "Done" : "Todo" } : item) })) })) });
              }} />
              <div>
                <div className="font-medium text-sm">{task.title}</div>
                <div className="text-xs text-muted-foreground">{task.id}</div>
              </div>
              <div className="flex items-center gap-1.5 text-xs">
                <Layers size={12} className="text-primary" />
                {task.feature}
              </div>
              <div>
                <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                  {valueLabel(task.status)}
                </Badge>
              </div>
              <div>
                <Badge
                  variant={readinessById.get(task.id)?.readiness === "ready" ? "default" : "outline"}
                  className="text-[10px] px-1.5 py-0 capitalize"
                  title={readinessById.get(task.id)?.unresolvedBlockers.join(", ")}
                >
                  {readinessById.get(task.id)?.readiness ?? "invalid"}
                </Badge>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Calendar size={12} />
                {task.dueDate || "Geen deadline"}
              </div>
              <span className="text-xs text-muted-foreground">{valueLabel(task.priority)}</span>
            </div>
          ))}
          {visibleTasks.length === 0 && (
            <div className="col-span-7 text-center py-20 border-2 border-dashed rounded-xl bg-muted/10 mx-4 my-8">
              <h3 className="text-lg font-semibold mb-2">{allTasks.length ? "Geen overeenkomende taken" : "Nog geen taken"}</h3>
              <p className="text-muted-foreground">{allTasks.length ? "Wijzig of wis de filters om meer taken te zien." : isLive ? "Leg werk vast voor beoordeling om de live workflow te starten." : "Voeg eerst een functie toe en maak dan een taak die eraan gekoppeld is."}</p>
            </div>
          )}
        </div>
        </div>
      </div>
    </div>
  );
};

export default Tasks;
