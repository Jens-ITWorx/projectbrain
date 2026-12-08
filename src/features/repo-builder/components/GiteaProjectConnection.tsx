import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ExternalLink, GitBranch, Loader2, RefreshCw, Search, Star, Unlink } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Checkbox, Input, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui";
import { giteaApi, type GiteaRepositoryLink, type GiteaRepositoryOption, type GiteaStatus } from "@/shared/api/giteaApi";
import { ApiError } from "@/shared/api/httpClient";
import { showError, showSuccess } from "@/utils/toast";
import { getUserFacingError } from "@/shared/lib/userFacingError";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";

const repositoryRoles: Array<{ value: GiteaRepositoryLink["role"]; label: string }> = [
  { value: "primary", label: "Primair" }, { value: "frontend", label: "Frontend" },
  { value: "backend", label: "Backend" }, { value: "infra", label: "Infrastructuur" },
  { value: "docs", label: "Documentatie" }, { value: "shared", label: "Gedeeld" }, { value: "other", label: "Overig" },
];

export const GiteaProjectConnection = ({ projectId }: { projectId: string }) => {
  const [status, setStatus] = useState<GiteaStatus>();
  const [links, setLinks] = useState<GiteaRepositoryLink[]>([]);
  const [repositories, setRepositories] = useState<GiteaRepositoryOption[]>([]);
  const [selected, setSelected] = useState("");
  const [query, setQuery] = useState("");
  const [accessMode, setAccessMode] = useState<"read_only" | "read_write">("read_write");
  const [role, setRole] = useState<GiteaRepositoryLink["role"]>("other");
  const [isPrimary, setIsPrimary] = useState(false);
  const [busy, setBusy] = useState(true);
  const [pendingTransfer, setPendingTransfer] = useState<{
    repository: string;
    accessMode: "read_only" | "read_write";
    role: GiteaRepositoryLink["role"];
    isPrimary: boolean;
    message: string;
  }>();
  const loadRequestId = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++loadRequestId.current;
    setBusy(true);
    if (projectBrainClientMode !== "real") {
      setStatus({ configured: false, reachable: false, mcpEnabled: false, linkedRepositories: 0 });
      setBusy(false);
      return;
    }
    try {
      const nextStatus = await giteaApi.status();
      if (requestId !== loadRequestId.current) return;
      setStatus(nextStatus);
      if (nextStatus.configured && nextStatus.reachable) {
        const [options, existing] = await Promise.all([giteaApi.repositories(), giteaApi.projectRepositories(projectId)]);
        if (requestId !== loadRequestId.current) return;
        setRepositories(options.filter((repository) => !repository.archived));
        setLinks(existing);
        if (existing.length === 0) { setIsPrimary(true); setRole("primary"); }
      }
    } catch (error) { if (requestId === loadRequestId.current) showError(getUserFacingError(error, "De Gitea-koppeling kon niet worden geladen.")); }
    finally { if (requestId === loadRequestId.current) setBusy(false); }
  }, [projectId]);

  useEffect(() => {
    setLinks([]); setRepositories([]); setSelected(""); setQuery(""); setPendingTransfer(undefined);
    void load();
    return () => { loadRequestId.current += 1; };
  }, [load]);
  const linkedNames = useMemo(() => new Set(links.map((link) => link.fullName)), [links]);
  const filteredRepositories = useMemo(() => repositories.filter((repo) => !query.trim() || `${repo.fullName} ${repo.description ?? ""}`.toLowerCase().includes(query.trim().toLowerCase())), [query, repositories]);

  const save = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const primary = links.length === 0 || isPrimary;
      await giteaApi.linkProject(projectId, selected, accessMode, { role: primary ? "primary" : role, isPrimary: primary });
      showSuccess(`${selected} is aan dit project gekoppeld`);
      setPendingTransfer(undefined);
      setSelected(""); setQuery(""); setIsPrimary(false); setRole("other");
      await load();
    } catch (error) {
      if (error instanceof ApiError && error.code === "GITEA_REPOSITORY_ALREADY_LINKED") {
        const primary = links.length === 0 || isPrimary;
        setPendingTransfer({ repository: selected, accessMode, role: primary ? "primary" : role, isPrimary: primary, message: error.message });
      } else {
        showError(getUserFacingError(error, "De repository kon niet worden gekoppeld."));
      }
    }
    finally { setBusy(false); }
  };

  const confirmTransfer = async () => {
    if (!pendingTransfer) return;
    setBusy(true);
    try {
      await giteaApi.linkProject(projectId, pendingTransfer.repository, pendingTransfer.accessMode, {
        role: pendingTransfer.role,
        isPrimary: pendingTransfer.isPrimary,
        transfer: true,
      });
      showSuccess(`${pendingTransfer.repository} is expliciet naar dit project verplaatst`);
      setPendingTransfer(undefined); setSelected(""); setQuery(""); setIsPrimary(false); setRole("other");
      await load();
    } catch (error) { showError(getUserFacingError(error, "De repository kon niet worden verplaatst.")); }
    finally { setBusy(false); }
  };

  const remove = async (link: GiteaRepositoryLink) => {
    if (!window.confirm(`Ontkoppel ${link.fullName} van dit project?`)) return;
    setBusy(true);
    try { await giteaApi.unlinkProjectRepository(projectId, link.id); showSuccess(`${link.fullName} ontkoppeld`); await load(); }
    catch (error) { showError(getUserFacingError(error, "De repository kon niet worden ontkoppeld.")); }
    finally { setBusy(false); }
  };

  return <Card id="gitea-live-repository">
    <CardHeader><div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><CardTitle className="flex items-center gap-2"><GitBranch size={18} />Gitea-repositories</CardTitle><CardDescription>Koppel één of meer repositories met een duidelijke rol. ProjectBrain en ChatGPT gebruiken exact dezelfde koppelingen en toegangsregels.</CardDescription></div><div className="flex gap-2"><Badge variant={status?.reachable ? "default" : "secondary"}>{status?.reachable ? "verbonden" : status?.configured ? "onbereikbaar" : "niet geconfigureerd"}</Badge><Button size="sm" variant="outline" onClick={() => void load()} disabled={busy} aria-label="Gitea-koppeling vernieuwen">{busy ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}</Button></div></div></CardHeader>
    <CardContent className="space-y-5">
      {!status?.configured ? <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm dark:bg-amber-950/20">Configureer PROJECTBRAIN_GITEA_URL en PROJECTBRAIN_GITEA_TOKEN op de server. Inloggegevens worden nooit in de browser opgeslagen.</div> : null}
      <div className="space-y-2">
        {links.map((link) => <div key={link.id} className="flex flex-col gap-3 rounded-lg border bg-muted/20 p-4 lg:flex-row lg:items-center lg:justify-between"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="truncate font-semibold">{link.fullName}</p>{link.isPrimary ? <Badge className="gap-1"><Star size={12} />Primair</Badge> : <Badge variant="outline">{repositoryRoles.find((item) => item.value === link.role)?.label ?? link.role}</Badge>}<Badge variant="secondary">{link.accessMode === "read_write" ? "Werkbranches + PR's" : "Alleen lezen"}</Badge></div><p className="mt-1 text-sm text-muted-foreground">Standaardbranch: {link.defaultBranch}</p></div><div className="flex gap-2">{link.htmlUrl ? <Button asChild size="sm" variant="outline"><a href={link.htmlUrl} target="_blank" rel="noreferrer">Open Gitea <ExternalLink size={14} className="ml-2" /></a></Button> : null}<Button size="sm" variant="outline" onClick={() => void remove(link)} disabled={busy}><Unlink size={14} className="mr-2" />Ontkoppelen</Button></div></div>)}
        {!busy && links.length === 0 ? <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Nog geen repository gekoppeld.</p> : null}
      </div>
      {pendingTransfer ? <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:bg-amber-950/20 dark:text-amber-100"><p className="font-semibold">Repository is al aan een ander project gekoppeld</p><p className="mt-1">{pendingTransfer.message}</p><p className="mt-2 text-xs">Verplaatsen verwijdert de koppeling bij het bronproject. Er gebeurt niets zonder jouw expliciete bevestiging.</p><div className="mt-3 flex flex-wrap gap-2"><Button size="sm" onClick={() => void confirmTransfer()} disabled={busy}>Repository verplaatsen</Button><Button size="sm" variant="outline" onClick={() => setPendingTransfer(undefined)} disabled={busy}>Annuleren</Button></div></div> : null}
      {status?.reachable ? <div className="space-y-4 rounded-xl border p-4"><div><p className="font-semibold">Repository toevoegen</p><p className="text-sm text-muted-foreground">Zoek in alle niet-gearchiveerde repositories die het Gitea-account kan zien.</p></div><div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Zoek op naam of beschrijving…" className="pl-9" /></div><div className="grid gap-3 lg:grid-cols-[1fr_180px_210px_auto] lg:items-end"><div className="space-y-2"><Label>Repository</Label><Select value={selected} onValueChange={setSelected}><SelectTrigger><SelectValue placeholder="Kies een Gitea-repository" /></SelectTrigger><SelectContent>{filteredRepositories.map((repo) => <SelectItem key={repo.id} value={repo.fullName}>{repo.fullName}{linkedNames.has(repo.fullName) ? " · reeds gekoppeld" : repo.canPush ? "" : " · alleen lezen"}</SelectItem>)}</SelectContent></Select></div><div className="space-y-2"><Label>Rol</Label><Select value={role} onValueChange={(value) => setRole(value as GiteaRepositoryLink["role"])} disabled={links.length === 0 || isPrimary}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{repositoryRoles.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent></Select></div><div className="space-y-2"><Label>Toegang</Label><Select value={accessMode} onValueChange={(value) => setAccessMode(value as "read_only" | "read_write")}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="read_write">Werkbranches + pull requests</SelectItem><SelectItem value="read_only">Alleen lezen</SelectItem></SelectContent></Select></div><Button onClick={() => void save()} disabled={busy || !selected}>{busy ? <Loader2 size={14} className="mr-2 animate-spin" /> : null}Koppelen</Button></div><label className="flex items-center gap-2 text-sm"><Checkbox checked={links.length === 0 || isPrimary} onCheckedChange={(value) => { setIsPrimary(Boolean(value)); if (value) setRole("primary"); }} disabled={links.length === 0} />Maak dit de primaire repository voor standaardacties</label></div> : null}
      <p className="text-xs text-muted-foreground">ProjectBrain schrijft nooit rechtstreeks naar de standaardbranch. Schrijven vereist een goedgekeurd deliveryplan, een geïsoleerde ChatGPT- of ProjectBrain-branch en eindigt via een pull request.</p>
    </CardContent>
  </Card>;
};
