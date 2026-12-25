import { getUserFacingError } from "@/shared/lib/userFacingError";
import { useCallback, useEffect, useState } from "react";
import { Building2, Loader2, Link2, Unlink } from "lucide-react";
import { apiPaths, type EntraLinkStatus } from "@projectbrain/contracts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { httpClient } from "@/shared/api/httpClient";
import { showError, showSuccess } from "@/utils/toast";

export const EntraIdentitySettings = () => {
  const [status, setStatus] = useState<EntraLinkStatus>();
  const [busy, setBusy] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const load = useCallback(async () => {
    try {
      const response = await httpClient.get<EntraLinkStatus>(apiPaths.auth.entraStatus);
      setStatus(response.data);
    } catch (error) {
      showError(getUserFacingError(error, "Entra-status kon niet worden geladen."));
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const link = async () => {
    setBusy(true);
    try {
      const response = await httpClient.post<{ authorizationUrl: string }>(apiPaths.auth.entraLinkStart);
      window.location.assign(response.data.authorizationUrl);
    } catch (error) {
      setBusy(false);
      showError(getUserFacingError(error, "Entra-koppeling kon niet worden gestart."));
    }
  };
  const unlink = async () => {
    if (!window.confirm("Microsoft Entra loskoppelen? De lokale owner-login blijft beschikbaar als herstelroute.")) return;
    setBusy(true);
    try {
      await httpClient.delete(apiPaths.auth.entraIdentity, { body: { currentPassword } });
      showSuccess("Microsoft Entra is losgekoppeld.");
      setCurrentPassword("");
      await load();
    } catch (error) {
      showError(getUserFacingError(error, "Entra kon niet worden losgekoppeld."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2"><Building2 className="h-5 w-5" />Microsoft Entra ID</CardTitle>
            <CardDescription>Server-side OpenID Connect-login voor dit ProjectBrain-account.</CardDescription>
          </div>
          <Badge variant={status?.linked ? "default" : "secondary"}>{status?.linked ? "Gekoppeld" : status?.enabled ? "Klaar om te koppelen" : "Niet geconfigureerd"}</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {!status ? <p className="text-sm text-muted-foreground">Entra-status laden…</p> : !status.enabled ? (
          <p className="text-sm text-muted-foreground">Voeg tenant-ID, client-ID en client credential uitsluitend aan de serverconfiguratie toe om Microsoft-login te activeren.</p>
        ) : status.linked ? (
          <>
            <div className="pb-tile p-4">
              <p className="font-medium">{status.displayName ?? "Microsoft-account"}</p>
              {status.preferredUsername ? <p className="text-sm text-muted-foreground">{status.preferredUsername}</p> : null}
              <p className="mt-2 text-xs text-muted-foreground">De duurzame Entra-identiteit (tenant + object-ID) is gekoppeld; het e-mailadres wordt niet gebruikt voor autorisatie.</p>
            </div>
            <div className="max-w-md space-y-2">
              <Label htmlFor="entra-unlink-password">Lokaal owner-wachtwoord ter bevestiging</Label>
              <Input id="entra-unlink-password" type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} />
            </div>
            <Button variant="outline" onClick={unlink} disabled={busy || currentPassword.length < 12}>{busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Unlink className="mr-2 h-4 w-4" />}Loskoppelen</Button>
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">Koppel eerst vanuit deze reeds geauthenticeerde sessie. Daarna kun je op het aanmeldscherm rechtstreeks Microsoft gebruiken.</p>
            <Button onClick={link} disabled={busy}>{busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Link2 className="mr-2 h-4 w-4" />}Mijn Microsoft-account koppelen</Button>
          </>
        )}
      </CardContent>
    </Card>
  );
};
