export const productTerms = {
  project: "Project",
  workItem: "Opdracht",
  decision: "Beslissing",
  result: "Resultaat",
  activity: "Activiteit",
  attention: "Jouw aandacht",
  extraSources: "Extra bronnen",
  repositoryAnalysis: "Repositoryanalyse",
  confirmedKnowledge: "Bevestigde projectkennis",
  technicalDetails: "Technische details",
} as const;

export type UserWorkState = "working" | "needs_user" | "waiting_external" | "blocked" | "ready";

export const userWorkStateCopy: Record<UserWorkState, { label: string; description: string }> = {
  working: {
    label: "ProjectBrain werkt",
    description: "ProjectBrain kan zelfstandig verder met de huidige opdracht.",
  },
  needs_user: {
    label: "Jouw beslissing nodig",
    description: "ProjectBrain heeft een inhoudelijke of risicovolle keuze van jou nodig.",
  },
  waiting_external: {
    label: "Wacht op extern systeem",
    description: "ProjectBrain wacht op een externe controle, build, repository- of deploymentstap.",
  },
  blocked: {
    label: "Geblokkeerd",
    description: "ProjectBrain kan niet veilig verder totdat een blokkade is opgelost.",
  },
  ready: {
    label: "Klaar",
    description: "De opdracht is afgerond en het resultaat is beschikbaar.",
  },
};

export const technicalTermExplanations: Record<string, string> = {
  mcp: "De interne verbinding waarmee ChatGPT en ProjectBrain veilig samenwerken.",
  gitea: "De code-opslag en versiegeschiedenis van het project.",
  contextPack: "De relevante projectinformatie die ProjectBrain automatisch selecteert voor een opdracht.",
  skill: "Een intern uitvoeringsprofiel voor bouwen, testen of documenteren.",
  handoff: "Een interne overdracht waarmee ProjectBrain een begrensde bouwopdracht uitvoerbaar maakt.",
  sessionPack: "Een intern uitvoeringspakket met scope, validatie en terugrolinformatie.",
};
