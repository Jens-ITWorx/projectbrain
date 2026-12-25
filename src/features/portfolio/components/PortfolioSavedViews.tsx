"use client";

import { useState } from "react";
import { Bookmark, Check, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input } from "@/components/ui";
import type { SavedView } from "@/shared/api/realClient";

const suggestedViews = [
  { name: "Heeft aandacht nodig", filters: { focus: "attention" } },
  { name: "Actieve automatisering", filters: { focus: "active" } },
  { name: "Risico", filters: { focus: "risk" } },
  { name: "Klaar voor release", filters: { focus: "release-ready" } },
  { name: "Deployment nodig", filters: { focus: "needs-deployment" } },
  { name: "Recent gewijzigd", filters: { focus: "recently-changed" } },
  { name: "Verouderd", filters: { focus: "stale" } },
  { name: "Beveiliging", filters: { focus: "security" } },
  { name: "UX-schuld", filters: { focus: "ux-debt" } },
  { name: "Vastgezet", filters: { focus: "pinned" } },
] as const;
const customViewFilters = [
  ["attention", "Heeft aandacht nodig"],
  ["active", "Actieve automatisering"],
  ["risk", "Risico"],
  ["release-ready", "Klaar voor release"],
  ["needs-deployment", "Deployment nodig"],
  ["recently-changed", "Recent gewijzigd"],
  ["stale", "Verouderd"],
  ["security", "Beveiliging"],
  ["ux-debt", "UX-schuld"],
  ["pinned", "Vastgezet"],
] as const;

export const PortfolioSavedViews = ({
  selectedViewId,
  views,
  loading,
  saving,
  error,
  onSave,
  onUpdate,
  onRemove,
}: {
  selectedViewId?: string;
  views: SavedView[];
  loading: boolean;
  saving: boolean;
  error?: string;
  onSave: (name: string, filters: Record<string, unknown>) => Promise<boolean>;
  onUpdate: (viewId: string, name: string, filters: Record<string, unknown>) => Promise<boolean>;
  onRemove: (viewId: string) => Promise<void>;
}) => {
  const [name, setName] = useState("");
  const [customFocus, setCustomFocus] = useState<(typeof customViewFilters)[number][0]>("attention");
  const [editingViewId, setEditingViewId] = useState<string>();
  const [editingName, setEditingName] = useState("");
  const [editingFocus, setEditingFocus] = useState<(typeof customViewFilters)[number][0]>("attention");
  const save = async (viewName: string, filters: Record<string, unknown>) => {
    if (!viewName.trim() || saving) return;
    if (await onSave(viewName.trim(), filters)) setName("");
  };
  const startEditing = (view: SavedView) => {
    setEditingViewId(view.id);
    setEditingName(view.name);
    const focus = view.filtersJson.focus;
    setEditingFocus(customViewFilters.some(([value]) => value === focus) ? focus as typeof editingFocus : "attention");
  };
  const finishEditing = async () => {
    if (!editingViewId || !editingName.trim() || saving) return;
    if (await onUpdate(editingViewId, editingName.trim(), { focus: editingFocus })) setEditingViewId(undefined);
  };

  return <Card>
    <CardHeader className="pb-3">
      <CardTitle className="flex items-center gap-2"><Bookmark size={18} />Opgeslagen weergaven</CardTitle>
      <CardDescription>Bewaar een portfoliofilter zodat dezelfde operationele vraag altijd één klik weg is.</CardDescription>
    </CardHeader>
    <CardContent className="space-y-4">
      <div className="flex flex-wrap gap-2" aria-label="Voorgestelde weergaven">
        {suggestedViews.map((view) => <Button key={view.name} size="sm" variant="outline" onClick={() => void save(view.name, view.filters)} disabled={saving}><Plus size={13} />{view.name}</Button>)}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Naam van eigen weergave" aria-label="Naam van eigen weergave" />
        <select className="h-10 rounded-md border bg-background px-3 text-sm" value={customFocus} onChange={(event) => setCustomFocus(event.target.value as typeof customFocus)} aria-label="Filter voor eigen weergave">
          {customViewFilters.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <Button onClick={() => void save(name, { focus: customFocus })} disabled={!name.trim() || saving}><Plus size={14} />Opslaan</Button>
      </div>
      {loading ? <p className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 size={13} className="animate-spin" />Opgeslagen weergaven laden…</p> : null}
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
      {views.length ? <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {views.map((view) => <div key={view.id} className={`flex items-center justify-between gap-2 rounded-md border px-3 py-2 ${selectedViewId === view.id ? "border-primary bg-primary/5" : ""}`}>
          {editingViewId === view.id ? <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2"><Input className="h-8 min-w-36 flex-1" value={editingName} onChange={(event) => setEditingName(event.target.value)} aria-label="Naam van opgeslagen weergave" /><select className="h-8 rounded-md border bg-background px-2 text-xs" value={editingFocus} onChange={(event) => setEditingFocus(event.target.value as typeof editingFocus)} aria-label="Filter van opgeslagen weergave">{customViewFilters.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div> : <Link className="min-w-0" to={`/portfolio?view=${encodeURIComponent(view.id)}`}><p className="truncate text-sm font-medium">{view.name}</p><p className="text-xs text-muted-foreground">{selectedViewId === view.id ? "Actief · " : ""}{view.isPinned ? "Vastgezet" : "Eigen filter"}</p></Link>}
          <div className="flex shrink-0 items-center gap-1">{editingViewId === view.id ? <><Button size="icon" variant="ghost" aria-label={`Bewaar ${view.name}`} onClick={() => void finishEditing()} disabled={!editingName.trim() || saving}><Check size={14} /></Button><Button size="icon" variant="ghost" aria-label="Wijzigen annuleren" onClick={() => setEditingViewId(undefined)} disabled={saving}><X size={14} /></Button></> : <><Badge variant="secondary">{String(view.filtersJson.focus ?? "custom")}</Badge><Button size="icon" variant="ghost" aria-label={`Wijzig ${view.name}`} onClick={() => startEditing(view)} disabled={saving}><Pencil size={14} /></Button><Button size="icon" variant="ghost" aria-label={`Verwijder ${view.name}`} onClick={() => void onRemove(view.id)} disabled={saving}><Trash2 size={14} /></Button></>}</div>
        </div>)}
      </div> : <p className="text-sm text-muted-foreground">Nog geen eigen weergaven opgeslagen.</p>}
    </CardContent>
  </Card>;
};
