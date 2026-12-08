"use client";

import { useTheme } from "next-themes";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { PageHeader } from "@/components/ui/PageHeader";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { projectBrainBuildMetadataValues } from "@/shared/lib/buildMetadata";
import { McpEcosystemStatus } from "@/features/settings/components/McpEcosystemStatus";
import { EntraIdentitySettings } from "@/features/settings/components/EntraIdentitySettings";
import { ManagementOverview } from "@/features/settings/components/ManagementOverview";

const Settings = () => {
  const { theme, setTheme } = useTheme();
  const apiBaseUrl = import.meta.env.VITE_PROJECTBRAIN_API_URL?.trim() || "same-origin /api";
  const realMode = projectBrainClientMode === "real";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Instellingen"
        subtitle="Beheer verbindingen, identiteit en persoonlijke weergave. Interne build- en runtimegegevens staan apart onder technische details."
        actions={<Badge variant={realMode ? "default" : "secondary"}>{realMode ? "Live backend" : "Lokale voorbeeldmodus"}</Badge>}
      />

      <div className="grid gap-6">
        <ManagementOverview />
        <section id="connections" className="scroll-mt-24"><McpEcosystemStatus /></section>
        <section id="identity" className="scroll-mt-24"><EntraIdentitySettings /></section>

        <Card>
          <CardHeader><CardTitle>Weergave</CardTitle><CardDescription>Persoonlijke interface-instellingen worden direct toegepast en in deze browser onthouden.</CardDescription></CardHeader>
          <CardContent>
            <div className="flex items-center justify-between gap-4">
              <div className="space-y-0.5"><Label htmlFor="dark-mode">Donkere modus</Label><p className="text-sm text-muted-foreground">Wissel tussen een lichte en donkere interface.</p></div>
              <Switch id="dark-mode" checked={theme === "dark"} onCheckedChange={(checked) => setTheme(checked ? "dark" : "light")} />
            </div>
          </CardContent>
        </Card>

        <details className="rounded-xl border bg-card">
          <summary className="cursor-pointer list-none p-4 font-semibold">Technische runtime- en builddetails</summary>
          <div className="space-y-5 border-t p-4">
            <div className="rounded-md border bg-muted/20 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium">Clientmodus</p><Badge variant={realMode ? "default" : "secondary"}>{realMode ? "real" : "mock"}</Badge></div>
              <p className="mt-2 text-sm text-muted-foreground">{realMode ? "Deze interface gebruikt de Fastify/PostgreSQL-backend voor live ProjectBrain-data." : "Deze interface gebruikt lokale voorbeelddata; wijzigingen gelden niet als productie-runtimebewijs."}</p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-md border p-4"><p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Client env</p><p className="mt-2 break-all font-mono text-sm">VITE_PROJECTBRAIN_CLIENT_MODE={projectBrainClientMode}</p></div>
              <div className="rounded-md border p-4"><p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">API-basis</p><p className="mt-2 break-words font-mono text-sm">{apiBaseUrl}</p></div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {projectBrainBuildMetadataValues.map((item) => <div key={item.label} className="rounded-md border p-4"><div className="flex items-center justify-between gap-2"><p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{item.label}</p><Badge variant={item.provided ? "outline" : "secondary"}>{item.provided ? "ingesteld" : "ontbreekt"}</Badge></div><p className="mt-2 break-words font-mono text-sm">{item.value}</p><p className="mt-1 break-words text-xs text-muted-foreground">{item.envVar}</p></div>)}
            </div>
          </div>
        </details>
      </div>
    </div>
  );
};

export default Settings;
