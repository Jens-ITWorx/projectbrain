import { getUserFacingError } from "@/shared/lib/userFacingError";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ApiError, httpClient, setApiCsrfToken } from "@/shared/api/httpClient";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { apiPaths, type AuthUser } from "@projectbrain/contracts";

type AuthState = { user?: AuthUser; loading: boolean; error?: string };
type AuthContextValue = AuthState & {
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const bypass = projectBrainClientMode === "mock";
  const [state, setState] = useState<AuthState>({ loading: !bypass, user: bypass ? { id: "mock-owner", username: "Lokale eigenaar", role: "owner" } : undefined });

  const refresh = useCallback(async () => {
    if (bypass) return;
    try {
      const response = await httpClient.get<{ user: AuthUser; csrfToken: string }>(apiPaths.auth.session);
      setApiCsrfToken(response.data.csrfToken);
      setState({ loading: false, user: response.data.user });
    } catch (error) {
      const unauthenticated = error instanceof ApiError && error.statusCode === 401;
      if (unauthenticated) setApiCsrfToken(undefined);
      setState((current) => ({
        loading: false,
        user: unauthenticated ? undefined : current.user,
        error: unauthenticated
          ? undefined
          : "ProjectBrain kon je sessie tijdelijk niet controleren. Je bent niet automatisch afgemeld; probeer opnieuw.",
      }));
    }
  }, [bypass]);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    if (bypass) return;
    const retry = () => { void refresh(); };
    window.addEventListener("online", retry);
    const onVisibility = () => { if (document.visibilityState === "visible") retry(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("online", retry);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [bypass, refresh]);

  const login = useCallback(async (username: string, password: string) => {
    setState((current) => ({ ...current, loading: true, error: undefined }));
    try {
      const response = await httpClient.post<{ user: AuthUser; csrfToken: string }>(apiPaths.auth.login, { username, password });
      setApiCsrfToken(response.data.csrfToken);
      setState({ loading: false, user: response.data.user });
    } catch (error) {
      setState({ loading: false, error: getUserFacingError(error, "Aanmelden mislukt.") });
      throw error;
    }
  }, []);

  const logout = useCallback(async () => {
    await httpClient.post(apiPaths.auth.logout);
    setApiCsrfToken(undefined);
    setState({ loading: false });
  }, []);

  const value = useMemo(() => ({ ...state, login, logout, refresh }), [state, login, logout, refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
};
