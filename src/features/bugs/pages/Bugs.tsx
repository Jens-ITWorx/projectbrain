"use client";

import React from "react";
import { useParams } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Bug as BugIcon, Plus, Search, Filter, AlertCircle, Layers, User } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/shared/lib/utils";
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
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { showSuccess } from "@/utils/toast";
import { useProject } from "@/shared/contexts/ProjectContext";
import { PageHeader } from "@/components/ui/PageHeader";

const Bugs = () => {
  const { projectId } = useParams();
  const { projects } = useProject();
  const project = projects.find(p => p.id === projectId);
  const allBugs = project?.featureGroups.flatMap(g => g.features).flatMap(f => f.bugs) ?? [];

  const [isDialogOpen, setIsDialogOpen] = React.useState(false);

  const handleReportBug = (e: React.FormEvent) => {
    e.preventDefault();
    showSuccess("Bug reported successfully");
    setIsDialogOpen(false);
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Bugs"
        subtitle="Track and resolve regressions in your features."
        actions={
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="destructive" className="gap-2">
                <Plus size={16} />
                Report Bug
              </Button>
            </DialogTrigger>
            <DialogContent>
              <form onSubmit={handleReportBug}>
                <DialogHeader>
                  <DialogTitle>Report New Bug</DialogTitle>
                  <DialogDescription>
                    Provide details about the issue to help the team resolve it.
                  </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                  <div className="grid gap-2">
                    <Label htmlFor="title">Bug Title</Label>
                    <Input id="title" placeholder="e.g. App crashes on logout" required />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="feature">Affected Feature</Label>
                    <Select>
                      <SelectTrigger>
                        <SelectValue placeholder="Select feature" />
                      </SelectTrigger>
                      <SelectContent>
                        {project?.featureGroups.flatMap(g => g.features).map(f => (
                          <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="priority">Severity</Label>
                    <Select defaultValue="medium">
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="low">Low</SelectItem>
                        <SelectItem value="medium">Medium</SelectItem>
                        <SelectItem value="high">High</SelectItem>
                        <SelectItem value="critical">Critical</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="desc">Steps to Reproduce</Label>
                    <Textarea id="desc" placeholder="1. Go to... 2. Click on..." />
                  </div>
                </div>
                <DialogFooter>
                  <Button type="submit" variant="destructive">Report Bug</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        }
      />

      <div className="flex items-center gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
          <Input placeholder="Search bugs..." className="pl-10" />
        </div>
        <Button variant="outline" className="gap-2">
          <Filter size={16} /> Filter
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {allBugs.map((bug) => (
          <Card key={bug.id} className="hover:shadow-sm transition-shadow border-l-4 border-l-destructive">
            <CardContent className="p-6 flex items-center gap-6">
              <div className="p-3 rounded-full bg-destructive/10 text-destructive">
                <BugIcon size={24} />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs font-bold text-destructive uppercase tracking-tighter">{bug.id}</span>
                  <Badge
                    variant="outline"
                    className={cn(
                      "text-[10px] px-1.5 py-0",
                      bug.priority === "Critical" ? "bg-destructive text-destructive-foreground" : "text-destructive border-destructive/20"
                    )}
                  >
                    {bug.priority}
                  </Badge>
                  <span className="text-xs text-muted-foreground flex items-center gap-1 ml-2">
                    <Layers size={12} /> {bug.feature}
                  </span>
                </div>
                <h3 className="text-lg font-semibold">{bug.title}</h3>
                <div className="flex items-center gap-4 mt-2">
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <User size={12} /> Reported by {bug.reporter}
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <AlertCircle size={12} /> Status: {bug.status}
                  </div>
                </div>
              </div>
              <Button variant="outline" size="sm">View Details</Button>
            </CardContent>
          </Card>
        ))}
        {allBugs.length === 0 && (
          <div className="text-center py-20 border-2 border-dashed rounded-xl bg-muted/10">
            <BugIcon size={48} className="mx-auto text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">No bugs reported</h3>
            <p className="text-muted-foreground">Your features are looking clean!</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default Bugs;