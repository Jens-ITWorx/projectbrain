import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import { AppRoutes } from "./app/routes";
import { RuntimeErrorBoundary } from "@/shared/components/RuntimeErrorBoundary";
import { AuthProvider, useAuth } from "@/shared/contexts/AuthContext";
import { Login } from "@/features/auth/pages/Login";
import { ExperienceProvider } from "@/shared/contexts/ExperienceContext";

const AuthenticatedApp = () => {
  const { user, loading } = useAuth();
  if (loading) return <main className="flex min-h-screen items-center justify-center" aria-busy="true">ProjectBrain wordt veilig geladen…</main>;
  if (!user) return <Login />;
  return <AppRoutes />;
};

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ExperienceProvider>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <RuntimeErrorBoundary>
        <BrowserRouter>
          <AuthProvider>
            <AuthenticatedApp />
          </AuthProvider>
        </BrowserRouter>
      </RuntimeErrorBoundary>
    </TooltipProvider>
    </ExperienceProvider>
  </QueryClientProvider>
);

export default App;
