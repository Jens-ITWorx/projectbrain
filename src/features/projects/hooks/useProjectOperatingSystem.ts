import { useCallback, useEffect, useRef, useState } from "react";
import { projectBrainClientMode } from "@/shared/api/projectBrainClient";
import { realClient, type AutonomySimulation, type CompletionEvaluation, type ProjectPulse, type WorkGraphSnapshot } from "@/shared/api/realClient";

export type ProjectOperatingSystemState = {
  graph?: WorkGraphSnapshot;
  completion?: CompletionEvaluation;
  simulation?: AutonomySimulation;
  pulse?: ProjectPulse;
  loading: boolean;
  loaded: boolean;
  /** Only failed sources are named so partial, verified state remains usable. */
  error?: string;
  graphUnavailable: boolean;
};

type OperatingSystemPart = "werkplanning" | "Definition of Done" | "Auto Mode-vooruitblik" | "Project Pulse";

const failureMessage = (failed: OperatingSystemPart[]) =>
  failed.length ? `${failed.join(", ")} ${failed.length === 1 ? "is" : "zijn"} tijdelijk niet beschikbaar.` : undefined;

/**
 * The overview and operating-system panel must render the same snapshot. This
 * hook intentionally keeps verified partial results instead of replacing them
 * with a deceptive all-or-nothing empty state when one read fails.
 */
export const useProjectOperatingSystem = (projectId?: string): ProjectOperatingSystemState & { refresh: () => Promise<void> } => {
  const [state, setState] = useState<ProjectOperatingSystemState>({
    loading: projectBrainClientMode === "real",
    loaded: projectBrainClientMode !== "real",
    graphUnavailable: false,
  });
  const generation = useRef(0);

  const refresh = useCallback(async () => {
    if (!projectId || projectBrainClientMode !== "real") {
      setState({ loading: false, loaded: true, graphUnavailable: false });
      return;
    }
    const current = ++generation.current;
    setState((previous) => ({ ...previous, loading: true }));
    const results = await Promise.allSettled([
      realClient.operatingSystem.getWorkGraph(projectId),
      realClient.operatingSystem.getDefinitionOfDone(projectId),
      realClient.operatingSystem.getSimulation(projectId),
      realClient.operatingSystem.getPulse(projectId),
    ]);
    if (current !== generation.current) return;

    const [graph, completion, simulation, pulse] = results;
    const failed = ([
      graph.status === "rejected" ? "werkplanning" : undefined,
      completion.status === "rejected" ? "Definition of Done" : undefined,
      simulation.status === "rejected" ? "Auto Mode-vooruitblik" : undefined,
      pulse.status === "rejected" ? "Project Pulse" : undefined,
    ].filter(Boolean) as OperatingSystemPart[]);
    setState((previous) => ({
      graph: graph.status === "fulfilled" ? graph.value.data : previous.graph,
      completion: completion.status === "fulfilled" ? completion.value.data : previous.completion,
      simulation: simulation.status === "fulfilled" ? simulation.value.data : previous.simulation,
      pulse: pulse.status === "fulfilled" ? pulse.value.data : previous.pulse,
      loading: false,
      loaded: true,
      error: failureMessage(failed),
      graphUnavailable: graph.status === "rejected" && !previous.graph,
    }));
  }, [projectId]);

  useEffect(() => {
    setState({ loading: projectBrainClientMode === "real", loaded: projectBrainClientMode !== "real", graphUnavailable: false });
    void refresh();
    return () => { generation.current += 1; };
  }, [refresh]);

  return { ...state, refresh };
};
