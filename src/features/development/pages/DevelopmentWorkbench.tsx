"use client";

import React from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft, ExternalLink, File, FileCode2, Folder, GitBranch, GitCommitHorizontal,
  GitMerge, GitPullRequest, Loader2, Plus, RefreshCw, Save, ShieldCheck, Trash2,
} from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Label, PageHeader, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Textarea } from "@/components/ui";
import { giteaApi, type GiteaFile, type GiteaRepositoryLink, type GiteaWorkspace } from "@/shared/api/giteaApi";
import { ApiError } from "@/shared/api/httpClient";
import { realClient } from "@/shared/api/realClient";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import type { FeatureDelivery } from "@/shared/lib/featureDeliveryModel";
import { getValidationSyncMessage } from "@/shared/lib/validationSyncPresentation";
import { ProjectRouteFallback } from "@/shared/components/ProjectRouteFallback";
import { useProject } from "@/shared/contexts/ProjectContext";
import { showError, showSuccess } from "@/utils/toast";
import { getUserFacingError } from "@/shared/lib/userFacingError";

const branchSuggestion = (projectId: string) => `projectbrain/${projectId.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "project"}-${new Date().toISOString().slice(0, 16).replace(/[-T:]/g, "")}`;
const parentPath = (path: string) => path.split("/").slice(0, -1).join("/");
const isEditableBranch = (branch: string, defaultBranch?: string) => /^[a-z0-9][a-z0-9._/-]{0,299}$/i.test(branch)
  && !branch.includes("..") && !branch.includes("//") && !branch.endsWith("/") && !branch.endsWith(".lock") && branch !== defaultBranch;

const DevelopmentWorkbench = () => {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { projects } = useProject();
  const project = projects.find((item) => item.id === projectId);
  const resolvedProjectId = project?.id ?? projectId ?? "";
  const [workspace, setWorkspace] = React.useState<GiteaWorkspace>();
  const [repositories, setRepositories] = React.useState<GiteaRepositoryLink[]>([]);
  const [repositoryId, setRepositoryId] = React.useState("");
  const [deliveries, setDeliveries] = React.useState<FeatureDelivery[]>([]);
  const [deliveryId, setDeliveryId] = React.useState("");
  const [path, setPath] = React.useState("");
  const [ref, setRef] = React.useState("");
  const [selectedFile, setSelectedFile] = React.useState<GiteaFile>();
  const [editorContent, setEditorContent] = React.useState("");
  const [newFilePath, setNewFilePath] = React.useState("");
  const [branchName, setBranchName] = React.useState(() => branchSuggestion(resolvedProjectId));
  const [commitMessage, setCommitMessage] = React.useState("Update project files from ProjectBrain");
  const [pullRequestTitle, setPullRequestTitle] = React.useState(`ProjectBrain: continue ${project?.name ?? "project"}`);
  const [pullRequestBody, setPullRequestBody] = React.useState("Changes prepared and reviewed through the ProjectBrain Development Workbench.");
  const [loading, setLoading] = React.useState(true);
  const [actionBusy, setActionBusy] = React.useState(false);
  const [error, setError] = React.useState<string>();

  const loadWorkspace = React.useCallback(async (nextPath: string, nextRef: string, nextRepositoryId?: string) => {
    if (!resolvedProjectId) return;
    setLoading(true); setError(undefined);
    if (projectBrainClientMode !== "real") {
      setWorkspace(undefined);
      setRepositories([]);
      setDeliveries([]);
      setError("De live repositoryverkenner gebruikt Gitea. In lokale modus bereid je repositorystructuur en werkpakketten voor in Repositorybouwer.");
      setLoading(false);
      return;
    }
    try {
      const [data, deliveryResponse, repositoryResponse] = await Promise.all([
        giteaApi.workspace(resolvedProjectId, nextPath, nextRef || undefined, nextRepositoryId),
        realClient.initiatives.listFeatureDeliveries(resolvedProjectId),
        giteaApi.projectRepositories(resolvedProjectId),
      ]);
      setWorkspace(data); setPath(data.path); setRef(data.ref);
      setRepositories(repositoryResponse); setRepositoryId(data.link.id);
      setDeliveries(deliveryResponse.data);
      setDeliveryId((current) => {
        const matching = deliveryResponse.data.find((item) => item.spec.branch === data.ref && item.spec.repositoryId === data.link.id)?.id;
        const currentStillMatches = deliveryResponse.data.some((item) => item.id === current && (!item.spec.repositoryId || item.spec.repositoryId === data.link.id) && (!item.spec.branch || item.spec.branch === data.ref));
        return matching || (currentStillMatches ? current : "") || deliveryResponse.data.find((item) => item.spec.status === "approved")?.id || "";
      });
    } catch (cause) {
      const message = projectBrainClientMode !== "real"
        ? "De live repositorywerkbank is beschikbaar wanneer ProjectBrain met de backend is verbonden. In voorbeeldmodus worden geen echte Gitea-acties uitgevoerd."
        : cause instanceof ApiError && cause.code === "GITEA_LINK_NOT_FOUND"
        ? "Dit project heeft nog geen gekoppelde Gitea-repository."
        : getUserFacingError(cause, "De live repository kon niet worden geladen.");
      setError(message);
    } finally { setLoading(false); }
  }, [resolvedProjectId]);

  React.useEffect(() => { void loadWorkspace("", ""); }, [loadWorkspace]);

  const selectedDelivery = deliveries.find((item) => item.id === deliveryId);
  const dirty = Boolean(selectedFile && editorContent !== selectedFile.content);
  const diffStats = React.useMemo(() => {
    if (!selectedFile) return undefined;
    const before = selectedFile.content.split("\n"); const after = editorContent.split("\n");
    let changed = 0;
    for (let index = 0; index < Math.max(before.length, after.length); index += 1) if (before[index] !== after[index]) changed += 1;
    return { before: before.length, after: after.length, changed };
  }, [editorContent, selectedFile]);
  React.useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (dirty) event.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  React.useEffect(() => {
    if (!selectedDelivery || actionBusy || !["executing", "validating", "pull_request_open"].includes(selectedDelivery.spec.status)) return;
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void loadWorkspace(path, ref, repositoryId); }, 30_000);
    return () => window.clearInterval(timer);
  }, [actionBusy, loadWorkspace, path, ref, repositoryId, selectedDelivery]);
  React.useEffect(() => {
    setDeliveryId(""); setPath(""); setRef(""); setRepositoryId(""); setRepositories([]); setSelectedFile(undefined); setEditorContent(""); setNewFilePath("");
    setBranchName(branchSuggestion(resolvedProjectId));
  }, [resolvedProjectId]);

  if (!project) return <ProjectRouteFallback projectId={projectId} />;

  const entries = [...(workspace?.entries ?? [])].sort((a, b) => a.type === b.type ? a.name.localeCompare(b.name) : a.type === "dir" ? -1 : 1);
  const canWrite = workspace?.link.accessMode === "read_write";
  const livePullRequest = workspace?.pullRequests.find((item) => item.number === selectedDelivery?.spec.pullRequest?.number && item.head.ref === ref && item.state === "open" && !item.merged);
  const editable = !loading && !error && canWrite && isEditableBranch(ref, workspace?.link.defaultBranch) && selectedDelivery?.spec.branch === ref && (["executing", "validating"].includes(selectedDelivery.spec.status) || (selectedDelivery.spec.status === "pull_request_open" && Boolean(livePullRequest)));
  const activePullRequests = (workspace?.pullRequests ?? []).filter((pullRequest) => !ref || pullRequest.head.ref === ref);
  const availableDeliveries = deliveries.filter((item) =>
    ["approved", "executing", "validating", "pull_request_open"].includes(item.spec.status)
    && (!item.spec.repositoryId || item.spec.repositoryId === repositoryId));
  const discardAllowed = () => !dirty || window.confirm("Je hebt niet-gecommitte wijzigingen. Wil je ze verwerpen?");

  const openPath = async (entry: GiteaWorkspace["entries"][number]) => {
    if (actionBusy || !discardAllowed()) return;
    if (entry.type === "dir") { setSelectedFile(undefined); setEditorContent(""); await loadWorkspace(entry.path, ref, repositoryId); return; }
    setActionBusy(true);
    try { const file = await giteaApi.file(resolvedProjectId, entry.path, ref, repositoryId); setSelectedFile(file); setEditorContent(file.content); setNewFilePath(""); }
    catch (cause) { showError(getUserFacingError(cause, "Het bestand kon niet worden geladen.")); }
    finally { setActionBusy(false); }
  };

  const changeRef = async (nextRef: string) => {
    if (!discardAllowed()) return;
    setSelectedFile(undefined); setEditorContent(""); setRef(nextRef); await loadWorkspace("", nextRef, repositoryId);
  };

  const changeRepository = async (nextRepositoryId: string) => {
    if (!discardAllowed()) return;
    setSelectedFile(undefined); setEditorContent(""); setPath(""); setRef(""); setDeliveryId(""); setRepositoryId(nextRepositoryId);
    await loadWorkspace("", "", nextRepositoryId);
  };

  const createBranch = async () => {
    setActionBusy(true);
    try {
      if (!deliveryId) throw new Error("Selecteer eerst een goedgekeurd deliveryplan.");
      await giteaApi.createBranch(resolvedProjectId, deliveryId, branchName, workspace?.link.defaultBranch, repositoryId);
      showSuccess(`${branchName} created`); await changeRef(branchName);
    } catch (cause) { showError(getUserFacingError(cause, "De werkbranch kon niet worden gemaakt.")); }
    finally { setActionBusy(false); }
  };

  const startNewFile = () => {
    if (actionBusy || !discardAllowed()) return;
    const normalized = newFilePath.trim().replace(/^\/+/, "");
    if (!normalized) return;
    const targetPath = normalized.includes("/") || !path ? normalized : `${path}/${normalized}`;
    setSelectedFile({ path: targetPath, ref, sha: "", size: 0, content: "" }); setEditorContent("");
  };

  const saveFile = async () => {
    if (!selectedFile || !editable) return;
    setActionBusy(true);
    try {
      if (!deliveryId) throw new Error("Selecteer eerst het actieve deliveryplan.");
      const result = await giteaApi.saveFile(resolvedProjectId, { deliveryId, branch: ref, path: selectedFile.path, content: editorContent, message: commitMessage, expectedSha: selectedFile.sha || undefined });
      showSuccess(`${result.path} is ${result.action === "created" ? "aangemaakt" : "bijgewerkt"} op ${result.branch}`);
      const file = await giteaApi.file(resolvedProjectId, selectedFile.path, ref, repositoryId); setSelectedFile(file); setEditorContent(file.content);
      await loadWorkspace(parentPath(selectedFile.path), ref, repositoryId);
    } catch (cause) { showError(getUserFacingError(cause, "Het bestand kon niet worden gecommit.")); }
    finally { setActionBusy(false); }
  };

  const deleteFile = async () => {
    if (!selectedFile?.sha || !editable || !deliveryId || !window.confirm(`Verwijder ${selectedFile.path} uit ${ref}?`)) return;
    setActionBusy(true);
    try {
      await giteaApi.deleteFile(resolvedProjectId, { deliveryId, branch: ref, path: selectedFile.path, message: commitMessage, expectedSha: selectedFile.sha });
       showSuccess(`${selectedFile.path} verwijderd`); setSelectedFile(undefined); setEditorContent(""); await loadWorkspace(parentPath(selectedFile.path), ref, repositoryId);
    } catch (cause) { showError(cause instanceof Error ? cause.message : "Het bestand kon niet worden verwijderd"); }
    finally { setActionBusy(false); }
  };

  const syncValidation = async () => {
    if (!deliveryId) return; setActionBusy(true);
    try {
      const result = await giteaApi.syncValidation(resolvedProjectId, deliveryId);
      showSuccess(getValidationSyncMessage(result));
      await loadWorkspace(path, ref, repositoryId);
    }
    catch (cause) { showError(cause instanceof Error ? cause.message : "Validatie kon niet worden geverifieerd"); }
    finally { setActionBusy(false); }
  };

  const createPullRequest = async () => {
    if (!editable) return;
    setActionBusy(true);
    try {
      if (!deliveryId) throw new Error("Selecteer eerst het actieve deliveryplan.");
      const result = await giteaApi.createPullRequest(resolvedProjectId, { deliveryId, branch: ref, title: pullRequestTitle, body: pullRequestBody });
      showSuccess(`Pull request #${result.pullRequest.number} aangemaakt`); await loadWorkspace(path, ref, repositoryId);
    } catch (cause) { showError(getUserFacingError(cause, "De pull request kon niet worden gemaakt.")); }
    finally { setActionBusy(false); }
  };

  const mergePullRequest = async () => {
    const pullRequest = activePullRequests.find((item) => item.number === selectedDelivery?.spec.pullRequest?.number);
    if (!deliveryId || !pullRequest || selectedDelivery?.spec.status !== "pull_request_open") return;
    if (!window.confirm(`Merge pull request #${pullRequest.number} via squash en ruim ${pullRequest.head.ref} daarna op?`)) return;
    setActionBusy(true);
    try {
      const result = await giteaApi.mergePullRequest(resolvedProjectId, pullRequest.number, { deliveryId, expectedHeadSha: pullRequest.head.sha, method: "squash", deleteBranch: true });
      showSuccess(`Pull request #${pullRequest.number} gemerged${result.branchDeleted ? " en branch opgeruimd" : ""}`);
      setSelectedFile(undefined); setEditorContent("");
      await loadWorkspace("", workspace?.link.defaultBranch ?? "", repositoryId);
    } catch (cause) { showError(cause instanceof Error ? cause.message : "De pull request kon niet worden gemerged"); }
    finally { setActionBusy(false); }
  };

  return <div className="space-y-6">
    <PageHeader
      title={`${project.name} · repository`}
      subtitle="Bekijk, bewerk en lever de gekoppelde repository rechtstreeks vanuit ProjectBrain. Schrijven blijft beperkt tot de goedgekeurde deliverybranch ook wanneer een open pull request herstel nodig heeft."
      actions={<div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => navigate(`/projects/${project.id}/workspace`)}><ArrowLeft size={15} className="mr-2" />Workspace</Button>
        <Button variant="outline" onClick={() => void loadWorkspace(path, ref, repositoryId)} disabled={loading}><RefreshCw size={15} className="mr-2" />Vernieuwen</Button>
        {workspace?.link.htmlUrl ? <Button asChild variant="outline"><a href={workspace.link.htmlUrl} target="_blank" rel="noreferrer">Gitea <ExternalLink size={15} className="ml-2" /></a></Button> : null}
      </div>}
    />

    {error ? <Card className="border-amber-300"><CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-semibold">{projectBrainClientMode === "real" ? "Repository heeft aandacht nodig" : "Werk lokaal verder in Repositorybouwer"}</p><p className="text-sm text-muted-foreground">{error}</p></div><div className="flex flex-wrap gap-2">{projectBrainClientMode === "real" ? <Button variant="outline" onClick={() => void loadWorkspace(path, ref, repositoryId)}>Opnieuw proberen</Button> : <Button variant="outline" onClick={() => navigate(`/projects/${project.id}/overview`)}>Projectoverzicht</Button>}<Button onClick={() => navigate(`/projects/${project.id}/repo-builder#gitea-live-repository`)}>{projectBrainClientMode === "real" ? "Repository koppelen" : "Repository voorbereiden"}</Button></div></CardContent></Card> : null}

    {workspace ? <>
      <Card className="border-primary/25 bg-primary/5">
        <CardContent className="grid gap-4 p-5 lg:grid-cols-[1.2fr_1fr_1fr]">
          <div>
            <div className="flex flex-wrap items-center gap-2"><GitBranch size={18} className="text-primary" /><p className="font-semibold">{workspace.link.fullName}</p><Badge variant={canWrite ? "default" : "secondary"}>{canWrite ? "lezen + schrijven" : "alleen lezen"}</Badge>{dirty ? <Badge variant="secondary">Niet-gecommitte wijzigingen</Badge> : null}</div>
            <p className="mt-2 text-sm text-muted-foreground">Standaardbranch: {workspace.link.defaultBranch}. Rechtstreeks schrijven wordt door de server geblokkeerd.</p>
          </div>
          <div className="space-y-2"><Label>Repository</Label><Select disabled={actionBusy || loading} value={repositoryId} onValueChange={(value) => void changeRepository(value)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{repositories.map((repository) => <SelectItem key={repository.id} value={repository.id}>{repository.fullName} · {repository.role}{repository.isPrimary ? " · primair" : ""}</SelectItem>)}</SelectContent></Select></div>
          <div className="space-y-2"><Label>Actieve branch</Label><Select disabled={actionBusy || loading} value={ref} onValueChange={(value) => void changeRef(value)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{workspace.branches.map((branch) => <SelectItem key={branch.name} value={branch.name}>{branch.name}{branch.protected ? " · beschermd" : ""}</SelectItem>)}</SelectContent></Select></div>
        </CardContent>
      </Card>

      <Card><CardHeader><CardTitle>Deliveryplan</CardTitle><CardDescription>Elke branch, commit, validatie en pull request blijft gekoppeld aan één vooraf goedgekeurd plan en exact één repository.</CardDescription></CardHeader><CardContent className="grid gap-3 md:grid-cols-[1fr_auto] md:items-end"><div className="space-y-2"><Label>Actief plan</Label><Select disabled={actionBusy || loading} value={deliveryId} onValueChange={setDeliveryId}><SelectTrigger><SelectValue placeholder="Selecteer een deliveryplan" /></SelectTrigger><SelectContent>{availableDeliveries.map((item) => <SelectItem key={item.id} value={item.id}>{item.title} · v{item.spec.version} · {item.spec.status}</SelectItem>)}</SelectContent></Select>{selectedDelivery?.spec.changedFiles.length ? <p className="text-xs text-muted-foreground">Reeds gewijzigd: {selectedDelivery.spec.changedFiles.join(", ")}</p> : null}</div><Button variant="outline" onClick={() => navigate(`/projects/${project.id}/initiatives`)}>Plannen beheren</Button></CardContent></Card>

      {!editable && canWrite && selectedDelivery?.spec.status === "approved" ? <Card><CardHeader><CardTitle className="flex items-center gap-2"><ShieldCheck size={18} />Veilig repositorywerk starten</CardTitle><CardDescription>Maak een geïsoleerde deliverybranch vanaf {workspace.link.defaultBranch}. Bestaande en nieuwe geldige niet-standaardbranches kunnen daarna door ChatGPT of ProjectBrain worden voortgezet.</CardDescription></CardHeader><CardContent className="flex flex-col gap-3 sm:flex-row"><Input value={branchName} onChange={(event) => setBranchName(event.target.value)} aria-label="Nieuwe deliverybranch" /><Button onClick={() => void createBranch()} disabled={actionBusy || !isEditableBranch(branchName, workspace.link.defaultBranch) || !deliveryId}>{actionBusy ? <Loader2 size={15} className="mr-2 animate-spin" /> : <Plus size={15} className="mr-2" />}Werkbranch maken</Button></CardContent></Card> : null}

      <div className="grid gap-5 xl:grid-cols-[minmax(280px,0.75fr)_minmax(0,1.65fr)]">
        <Card className="min-w-0">
          <CardHeader><CardTitle>Repositorybestanden</CardTitle><CardDescription>{path || "/"} op {ref}</CardDescription></CardHeader>
          <CardContent className="space-y-3">
            {path ? <Button size="sm" variant="ghost" onClick={() => { if (discardAllowed()) void loadWorkspace(parentPath(path), ref, repositoryId); }}><ArrowLeft size={14} className="mr-2" />Bovenliggende map</Button> : null}
            <div className="max-h-[520px] space-y-1 overflow-auto rounded-lg border p-2">
              {loading ? <p className="p-3 text-sm text-muted-foreground">Repository laden…</p> : entries.map((entry) => <button key={entry.path} type="button" disabled={actionBusy} onClick={() => void openPath(entry)} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-muted"><span className="text-primary">{entry.type === "dir" ? <Folder size={16} /> : <File size={16} />}</span><span className="min-w-0 flex-1 truncate">{entry.name}</span>{entry.type === "file" ? <span className="text-xs text-muted-foreground">{entry.size} B</span> : null}</button>)}
              {!loading && !entries.length ? <p className="p-3 text-sm text-muted-foreground">Geen bestanden in deze map.</p> : null}
            </div>
            {editable ? <div className="space-y-2 rounded-lg border border-dashed p-3"><Label>Bestand maken {path ? `in ${path}` : ""}</Label><div className="flex gap-2"><Input value={newFilePath} onChange={(event) => setNewFilePath(event.target.value)} placeholder="volgende-stap.md" /><Button size="sm" variant="outline" onClick={startNewFile} disabled={!newFilePath.trim()} aria-label="Nieuw bestand voorbereiden"><Plus size={14} /></Button></div></div> : null}
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader><CardTitle className="flex items-center gap-2"><FileCode2 size={18} />{selectedFile?.path ?? "Bestandseditor"}{dirty ? <Badge variant="secondary">Gewijzigd</Badge> : null}</CardTitle><CardDescription>{selectedFile ? `${selectedFile.size} bytes · ${selectedFile.ref}` : "Selecteer een tekstbestand om het te bekijken."}</CardDescription></CardHeader>
          <CardContent className="space-y-4">
            {selectedFile ? <>
              <Textarea value={editorContent} onChange={(event) => setEditorContent(event.target.value)} readOnly={!editable || actionBusy} className="min-h-[420px] resize-y font-mono text-xs leading-5" spellCheck={false} aria-label="Repository file content" />
              {dirty && diffStats ? <details className="rounded-lg border bg-muted/30 p-3"><summary className="cursor-pointer text-sm font-medium">Wijzigingsvoorbeeld · {diffStats.changed} gewijzigde regels · {diffStats.before} → {diffStats.after} regels</summary><div className="mt-3 grid gap-3 lg:grid-cols-2"><div><p className="mb-2 text-xs font-medium text-muted-foreground">Voor commit</p><pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-md bg-background p-3 text-xs">{selectedFile.content.slice(0, 12_000) || "(nieuw bestand)"}</pre></div><div><p className="mb-2 text-xs font-medium text-muted-foreground">Na commit</p><pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-md bg-background p-3 text-xs">{editorContent.slice(0, 12_000) || "(leeg bestand)"}</pre></div></div></details> : null}
              {editable ? <div className="grid gap-3 md:grid-cols-[1fr_auto_auto] md:items-end"><div className="space-y-2"><Label>Commitbericht</Label><Input value={commitMessage} onChange={(event) => setCommitMessage(event.target.value)} /></div><Button onClick={() => void saveFile()} disabled={actionBusy || !dirty || commitMessage.trim().length < 3}><Save size={15} className="mr-2" />Bestand committen</Button>{selectedFile.sha ? <Button variant="destructive" onClick={() => void deleteFile()} disabled={actionBusy || commitMessage.trim().length < 3}><Trash2 size={15} className="mr-2" />Verwijderen</Button> : null}</div> : <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">Selecteer het deliveryplan dat deze ChatGPT- of ProjectBrain-branch bezit om te bewerken.</p>}
            </> : <div className="flex min-h-[420px] flex-col items-center justify-center rounded-lg border border-dashed text-center"><FileCode2 size={32} className="text-muted-foreground" /><p className="mt-3 font-medium">Kies een bestand om te beginnen</p><p className="mt-1 max-w-sm text-sm text-muted-foreground">Je kunt elk veilig tekstbestand bekijken. Bewerken en committen wordt beschikbaar op de toegewezen deliverybranch.</p></div>}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card><CardHeader><CardTitle className="flex items-center gap-2"><GitPullRequest size={18} />Pull requests voor deze branch</CardTitle><CardDescription>Wijzigingen blijven controleerbaar in Gitea voor ze {workspace.link.defaultBranch} bereiken.</CardDescription></CardHeader><CardContent className="space-y-2">{activePullRequests.map((pullRequest) => <a key={pullRequest.id} href={pullRequest.html_url} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-3 rounded-lg border p-3 hover:border-primary/50"><div><p className="font-medium">#{pullRequest.number} {pullRequest.title}</p><p className="text-xs text-muted-foreground">{pullRequest.head.ref} → {pullRequest.base.ref}</p></div><ExternalLink size={14} /></a>)}{!activePullRequests.length ? <p className="text-sm text-muted-foreground">Geen open pull request voor {ref}.</p> : null}</CardContent></Card>
        <Card><CardHeader><CardTitle className="flex items-center gap-2"><GitCommitHorizontal size={18} />Deze branch opleveren</CardTitle><CardDescription>ProjectBrain synchroniseert het bewijs dat bij het repositorybeleid hoort. ci_v1 controleert een echte Actions-run op de exacte head; protected_source koppelt lokale rapportage aan branchbescherming en native PR-review. Lokale checks gelden nooit als Actions-pass.</CardDescription></CardHeader><CardContent className="space-y-3"><div className="space-y-2"><Label>Pull-requesttitel</Label><Input value={pullRequestTitle} onChange={(event) => setPullRequestTitle(event.target.value)} /></div><div className="space-y-2"><Label>Beschrijving</Label><Textarea value={pullRequestBody} onChange={(event) => setPullRequestBody(event.target.value)} className="min-h-28" /></div><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => void syncValidation()} disabled={!editable || actionBusy}>Validatiebron synchroniseren</Button><Button onClick={() => void createPullRequest()} disabled={!editable || selectedDelivery?.spec.status !== "validating" || actionBusy || pullRequestTitle.trim().length < 3}><GitPullRequest size={15} className="mr-2" />Pull request maken</Button><Button onClick={() => void mergePullRequest()} disabled={selectedDelivery?.spec.status !== "pull_request_open" || !activePullRequests.some((item) => item.number === selectedDelivery.spec.pullRequest?.number) || actionBusy}><GitMerge size={15} className="mr-2" />PR mergen en branch opruimen</Button></div>{!editable && selectedDelivery?.spec.status !== "pull_request_open" ? <p className="text-xs text-muted-foreground">Selecteer de branch en het deliveryplan dat deze branch bezit.</p> : null}</CardContent></Card>
      </div>
    </> : null}
  </div>;
};

export default DevelopmentWorkbench;
