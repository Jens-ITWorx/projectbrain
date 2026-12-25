import { useEffect, useSyncExternalStore } from "react";
import { realClient, type PortfolioControlPlane } from "@/shared/api/realClient";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";

/**
 * One portfolio snapshot for the header, the sidebar and Home, so they never show
 * different numbers and never request the same data three times.
 */
type Snapshot = { data?: PortfolioControlPlane; error?: string; isLoading: boolean };
const enabled = projectBrainClientMode === "real";
const initial: Snapshot = { isLoading: enabled };
let snapshot = initial;
let inFlight: Promise<void> | undefined;
let generation = 0;
const listeners = new Set<() => void>();
const publish = (next: Snapshot) => { snapshot = next; listeners.forEach((listener) => listener()); };

export const reloadPortfolioSnapshot = (): Promise<void> => {
  if (!enabled) return Promise.resolve();
  if (inFlight) return inFlight;
  const current = generation;
  publish({ ...snapshot, isLoading: true });
  const request = realClient.portfolio.getControlPlane()
    .then((result) => { if (current === generation) publish({ data: result.data, isLoading: false }); })
    .catch((cause: unknown) => { if (current === generation) publish({ ...snapshot, error: cause instanceof Error ? cause.message : "Home kon niet volledig worden geladen.", isLoading: false }); })
    .finally(() => { if (inFlight === request) inFlight = undefined; });
  inFlight = request;
  return request;
};

export const updatePortfolioSnapshot = (update: (current: PortfolioControlPlane) => PortfolioControlPlane) => {
  if (snapshot.data) publish({ ...snapshot, data: update(snapshot.data) });
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    // Nobody is looking any more (sign-out): the next session starts clean.
    if (!listeners.size) { generation += 1; inFlight = undefined; snapshot = initial; }
  };
};

export const usePortfolioControlPlaneData = () => {
  const state = useSyncExternalStore(subscribe, () => snapshot, () => initial);
  useEffect(() => { if (!snapshot.data && !inFlight) void reloadPortfolioSnapshot(); }, []);
  return { ...state, reload: reloadPortfolioSnapshot };
};
