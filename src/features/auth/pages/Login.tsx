import { useEffect, useState, type FormEvent } from "react";
import { Building2, Loader2, LockKeyhole, RefreshCw, WifiOff } from "lucide-react";
import { useAuth } from "@/shared/contexts/AuthContext";
import { httpClient } from "@/shared/api/httpClient";
import { apiPaths, type EntraPublicConfig } from "@projectbrain/contracts";
import { BrandMark } from "@/shared/components/ProjectSign";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { buildEntraStartUrl } from "../lib/authNavigation";

const lines = [[1, 300], [7, 520], [10, 180], [2, 430], [4, 300], [3, 430], [8, 180]] as const;

/** The Netkaart without any project on it: seven lines running to their stations. */
const LinesArtwork = () => <svg viewBox="0 0 640 620" preserveAspectRatio="xMinYMid slice" aria-hidden="true" className="absolute inset-0 h-full w-full">
  {lines.map(([line, end], index) => <path key={line} d={`M-400 ${100 + index * 70}H${end}`} stroke={`var(--pb-line-${line})`} strokeWidth={3} strokeLinecap="round" fill="none" />)}
  {[180, 430].map((x) => <rect key={x} x={x - 8} y={60} width={16} height={500} rx={8} fill="hsl(var(--card))" stroke="hsl(var(--input))" strokeWidth={1} />)}
  {lines.map(([line, end], index) => <g key={line}>{[180, 430].filter((x) => x < end).map((x) => <circle key={x} cx={x} cy={100 + index * 70} r={3.5} fill={`var(--pb-line-${line})`} />)}<circle cx={end} cy={100 + index * 70} r={10} fill={`var(--pb-line-${line})`} /><circle cx={end} cy={100 + index * 70} r={3} fill="#fff" /></g>)}
</svg>;

export const Login = () => {
  const { login, loading, error, refresh } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [entraState, setEntraState] = useState<"loading" | "enabled" | "disabled" | "unavailable">("loading");
  const entraError = new URLSearchParams(window.location.search).get("entraError");
  const entraErrorMessage: Record<string, string> = {
    cancelled: "Aanmelden met Microsoft werd geannuleerd.",
    expired_attempt: "De Microsoft-aanmeldpoging is verlopen. Probeer opnieuw.",
    not_linked: "Dit Microsoft-account is nog niet gekoppeld. Meld één keer aan met het lokale owner-account en koppel Entra onder Settings.",
    invalid_callback: "Microsoft stuurde geen geldige aanmeldrespons terug.",
    authentication_failed: "Microsoft Entra kon niet veilig worden gevalideerd. Probeer opnieuw of gebruik de herstel-login.",
  };
  useEffect(() => {
    let active = true;
    void httpClient.get<EntraPublicConfig>(apiPaths.auth.entraConfig)
      .then((response) => { if (active) setEntraState(response.data.enabled ? "enabled" : "disabled"); })
      .catch(() => { if (active) setEntraState("unavailable"); });
    return () => { active = false; };
  }, []);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    try { await login(username.trim(), password); } catch { /* Error is rendered by the provider. */ }
  };
  const startEntraLogin = () => {
    window.location.assign(buildEntraStartUrl(apiPaths.auth.entraStart, window.location));
  };

  return (
    <main className="grid min-h-screen bg-background lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <div className="relative hidden overflow-hidden bg-muted/60 lg:block"><LinesArtwork /></div>
      <div className="flex items-center justify-center p-6 sm:p-12">
      <Card className="w-full max-w-md !border-0 !bg-transparent !shadow-none">
        <CardHeader className="space-y-3 px-0">
          <BrandMark size={40} />
          <CardTitle className="pb-page-title !text-[30px]">Aanmelden bij ProjectBrain</CardTitle>
          <CardDescription>Meld aan met Microsoft Entra ID of gebruik het lokale owner-account als herstelroute.</CardDescription>
        </CardHeader>
        <CardContent className="px-0">
          {entraState === "enabled" || entraState === "unavailable" ? (
            <>
              <Button type="button" variant="outline" className="w-full" onClick={startEntraLogin}>
                <Building2 className="mr-2 h-4 w-4" aria-hidden="true" />
                Aanmelden met Microsoft
              </Button>
              {entraState === "unavailable" ? <p className="mt-2 flex items-start gap-2 text-xs text-warning"><WifiOff className="mt-0.5 h-3.5 w-3.5 shrink-0" />De Microsoft-status kon niet worden gecontroleerd. Je kunt de koppeling toch opnieuw proberen.</p> : null}
              <div className="my-5 flex items-center gap-3" aria-hidden="true"><span className="h-px flex-1 bg-border" /><span className="text-xs text-muted-foreground">of herstel-login</span><span className="h-px flex-1 bg-border" /></div>
            </>
          ) : null}
          {entraError ? <p role="alert" className="mb-4 text-sm text-destructive">{entraErrorMessage[entraError] ?? "Aanmelden met Microsoft is mislukt."}</p> : null}
          <form className="space-y-4" onSubmit={submit}>
            <div className="space-y-2">
              <Label htmlFor="projectbrain-username">Gebruikersnaam</Label>
              <Input className="h-12 text-base" id="projectbrain-username" name="username" autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} required minLength={3} autoFocus />
            </div>
            <div className="space-y-2">
              <Label htmlFor="projectbrain-password">Wachtwoord</Label>
              <Input className="h-12 text-base" id="projectbrain-password" name="password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={12} />
            </div>
            {error ? <div role="alert" className="space-y-2 rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm text-warning"><p>{error}</p><Button type="button" size="sm" variant="outline" onClick={() => void refresh()}><RefreshCw className="mr-2 h-3.5 w-3.5" />Sessie opnieuw controleren</Button></div> : null}
            <Button type="submit" size="lg" className="w-full" disabled={loading || !username.trim() || password.length < 12}>
              {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : <LockKeyhole className="mr-2 h-4 w-4" aria-hidden="true" />}
              Aanmelden
            </Button>
          </form>
        </CardContent>
      </Card>
      </div>
    </main>
  );
};
