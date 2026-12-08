export type ProjectBrainClientMode = "mock" | "real";

export const projectBrainClientMode: ProjectBrainClientMode =
  import.meta.env.VITE_PROJECTBRAIN_CLIENT_MODE === "real" ? "real" : "mock";
