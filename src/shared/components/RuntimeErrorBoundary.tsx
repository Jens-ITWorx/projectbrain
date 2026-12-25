import React from "react";
import { AlertTriangle, Clipboard, Home, RefreshCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { appLogger } from "@/shared/lib/appLogger";

type RuntimeErrorBoundaryState = {
  error?: Error;
  errorInfo?: React.ErrorInfo;
};

export class RuntimeErrorBoundary extends React.Component<React.PropsWithChildren, RuntimeErrorBoundaryState> {
  state: RuntimeErrorBoundaryState = {};

  static getDerivedStateFromError(error: Error): RuntimeErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    this.setState({ error, errorInfo });
    appLogger.error("Renderfout in React", {
      message: error.message,
      stack: error.stack,
      componentStack: errorInfo.componentStack,
    });
  }

  private getDiagnosticText() {
    const error = this.state.error;
    return [
      "ProjectBrain-frontendfout",
      error ? `${error.name}: ${error.message}` : "Onbekende fout",
      error?.stack ?? "Geen stacktrace beschikbaar",
      this.state.errorInfo?.componentStack ?? "Geen componentstack beschikbaar",
      `Path: ${window.location.pathname}${window.location.search}`,
      `User agent: ${navigator.userAgent}`,
    ].join("\n\n");
  }

  private copyDiagnostics = async () => {
    try {
      await navigator.clipboard.writeText(this.getDiagnosticText());
    } catch (error) {
      appLogger.warn("Diagnostiek kopiëren mislukt", { error });
    }
  };

  render() {
    if (!this.state.error) {
      return this.props.children;
    }

    return (
      <main className="min-h-screen bg-slate-950 p-6 text-slate-100">
        <div className="mx-auto flex min-h-[80vh] max-w-3xl items-center justify-center">
          <Card className="w-full border-destructive/30 bg-slate-900 text-slate-100 shadow-2xl">
            <CardHeader className="space-y-3">
              <Badge className="w-fit border-destructive/30 bg-destructive/10 text-destructive" variant="outline">
                <AlertTriangle className="mr-2 h-4 w-4" />
                Bewaker van de frontend
              </Badge>
              <CardTitle className="text-2xl">ProjectBrain kon deze pagina niet veilig renderen</CardTitle>
              <CardDescription className="text-slate-300">
                De app is niet blanco blijven hangen: de globale ErrorBoundary heeft de crash opgevangen. Herlaad eerst de pagina. Als dit blijft gebeuren, kopieer de fout hieronder.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 font-mono text-sm text-destructive">
                {this.state.error.name}: {this.state.error.message}
              </div>
              {this.state.errorInfo?.componentStack ? (
                <pre className="pb-tile max-h-56 overflow-auto border-slate-700 bg-slate-950 p-4 text-xs text-slate-300">
                  {this.state.errorInfo.componentStack.trim()}
                </pre>
              ) : null}
              <div className="flex flex-wrap gap-3">
                <Button onClick={() => window.location.reload()} className="gap-2">
                  <RefreshCcw className="h-4 w-4" />
                  App herladen
                </Button>
                <Button variant="outline" onClick={this.copyDiagnostics} className="gap-2">
                  <Clipboard className="h-4 w-4" />
                  Diagnostiek kopiëren
                </Button>
                <Button variant="outline" onClick={() => window.location.assign("/")} className="gap-2">
                  <Home className="h-4 w-4" />
                  Naar Projecten
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
    );
  }
}
