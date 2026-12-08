import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Copy, ExternalLink, GitBranch, Loader2, RefreshCw, ShieldCheck, XCircle } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import { giteaApi, type GiteaStatus } from "@/shared/api/giteaApi";
import { showError, showSuccess } from "@/utils/toast";

export const McpEcosystemStatus = () => {
  const [status, setStatus] = useState<GiteaStatus>();
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setStatus(await giteaApi.status());
    } catch (error) {
      showError(error instanceof Error ? error.message : "Integratiestatus is tijdelijk niet beschikbaar.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const ready = Boolean(status?.reachable && status.mcpEnabled);
  const copyUrl = async () => {
    if (!status?.mcpUrl) return;
    await navigator.clipboard.writeText(status.mcpUrl);
    showSuccess("Connector-URL gekopieerd.");
  };

  return <Card>
    <CardHeader>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div><CardTitle className="flex items-center gap-2"><ShieldCheck size={18}/>ProjectBrain-verbindingen</CardTitle><CardDescription>Controleer of ProjectBrain repository's kan lezen/wijzigen en of de ChatGPT-integratie operationeel is. Credentials blijven server-side.</CardDescription></div>
        <div className="flex items-center gap-2">{loading ? <Loader2 className="animate-spin" size={18}/> : <Badge variant={ready ? "default" : "secondary"}>{ready ? "Operationeel" : "Aandacht nodig"}</Badge>}<Button size="icon" variant="outline" onClick={() => void load()} disabled={loading} aria-label="Verbindingen opnieuw controleren"><RefreshCw size={15} className={loading ? "animate-spin" : ""}/></Button></div>
      </div>
    </CardHeader>
    <CardContent className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border p-4"><div className="flex items-center gap-2 text-sm font-medium">{status?.reachable ? <CheckCircle2 size={16} className="text-emerald-600"/> : <XCircle size={16} className="text-amber-600"/>}Repositoryserver</div><p className="mt-2 text-sm text-muted-foreground">{status?.reachable ? `Verbonden${status.identity ? ` als ${status.identity}` : ""}` : status?.configured ? status.error ?? "Niet bereikbaar" : "Serverconfiguratie ontbreekt"}</p></div>
        <div className="rounded-lg border p-4"><div className="flex items-center gap-2 text-sm font-medium"><GitBranch size={16}/>Beheerde repository's</div><p className="mt-2 text-2xl font-semibold">{status?.linkedRepositories ?? 0}</p><p className="mt-1 text-xs text-muted-foreground">expliciet aan ProjectBrain gekoppeld</p></div>
        <div className="rounded-lg border p-4"><div className="flex items-center gap-2 text-sm font-medium">{status?.mcpEnabled ? <CheckCircle2 size={16} className="text-emerald-600"/> : <XCircle size={16} className="text-amber-600"/>}ChatGPT-integratie</div><p className="mt-2 text-sm text-muted-foreground">{status?.mcpEnabled ? "Ingeschakeld en server-side beveiligd" : "Niet actief op de server"}</p></div>
      </div>

      {!ready && !loading ? <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"><p className="font-semibold">Niet alle beheerverbindingen zijn operationeel</p><p className="mt-1">ProjectBrain blijft bestaande projectdata tonen, maar autonome repository-uitvoering kan beperkt zijn totdat de verbinding hersteld is.</p></div> : null}

      <details className="rounded-lg border bg-muted/15">
        <summary className="cursor-pointer list-none p-3 text-sm font-medium">Technische verbindingsdetails</summary>
        <div className="space-y-3 border-t p-3">
          {status?.mcpUrl ? <div className="flex flex-col gap-3 rounded-lg border bg-background p-3 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-sm font-medium">ChatGPT connector-URL</p><p className="mt-1 break-all font-mono text-xs text-muted-foreground">{status.mcpUrl}</p></div><div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => void copyUrl()}><Copy size={14}/>Kopiëren</Button>{status.baseUrl ? <Button asChild size="sm" variant="outline"><a href={status.baseUrl} target="_blank" rel="noreferrer">Gitea <ExternalLink size={14}/></a></Button> : null}</div></div> : <p className="text-sm text-muted-foreground">Geen connector-URL beschikbaar.</p>}
          <p className="text-xs text-muted-foreground">Repositorywrites vereisen read-write toegang, een geïsoleerde change branch en de ingestelde review/validatievoorwaarden. ProjectBrain bewaart geen Gitea-token in de browser.</p>
        </div>
      </details>
    </CardContent>
  </Card>;
};
