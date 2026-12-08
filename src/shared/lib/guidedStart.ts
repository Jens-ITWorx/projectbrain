import type { WizardDocumentationDepth, WizardProjectType } from "@/shared/lib/projectWizard";

export type StartPath = "no-idea" | "rough-idea" | "source-material" | "existing-repo" | "direct-project" | "existing-project";

export type GuidedIdeaDirection = {
  id: string;
  title: string;
  description: string;
  projectType: WizardProjectType;
  documentationDepth: WizardDocumentationDepth;
  targetAudience: string;
  primaryGoal: string;
  firstSlice: string;
  whyItFits: string[];
  risks: string[];
};

const normalizeWords = (value: string) =>
  value
    .toLowerCase()
    .replace(/[-_/]+/g, " ")
    .replace(/[^a-z0-9\s]+/g, " ")
    .split(/\s+/)
    .map((word) => word.trim())
    .filter(Boolean);

const hasAny = (words: string[], candidates: string[]) => candidates.some((candidate) => words.includes(candidate));

const detectProjectType = (text: string): WizardProjectType => {
  const words = normalizeWords(text);
  if (hasAny(words, ["mobile", "android", "ios", "phone", "notification", "quest", "habit"])) return "mobile-app";
  if (hasAny(words, ["docker", "unraid", "self", "hosted", "homelab", "server", "nas"])) return "self-hosted-platform";
  if (hasAny(words, ["ai", "agent", "prompt", "context", "brain", "automation", "llm"])) return "ai-platform";
  if (hasAny(words, ["game", "rom", "pokemon", "quest", "level", "rpg"])) return "game-rom-hack";
  if (hasAny(words, ["extension", "browser", "chrome", "firefox"])) return "browser-extension";
  if (hasAny(words, ["api", "backend", "service", "database", "worker"])) return "api-backend-service";
  if (hasAny(words, ["wiki", "docs", "documentation", "knowledge", "manual"])) return "documentation-knowledge-project";
  return "webapp";
};

const labelFromType: Record<WizardProjectType, string> = {
  webapp: "Webapp",
  "mobile-app": "Mobiele app",
  "self-hosted-platform": "Zelfgehost platform",
  "ai-platform": "AI-platform",
  "game-rom-hack": "Gameontwerpproject",
  "browser-extension": "Browserextensie",
  "api-backend-service": "Backenddienst",
  "documentation-knowledge-project": "Kennissysteem",
};

const titleCase = (value: string) =>
  value
    .split(/\s+/)
    .map((word) => (word.length <= 2 ? word.toUpperCase() : `${word.charAt(0).toUpperCase()}${word.slice(1)}`))
    .join(" ");

const createMatchedTitle = (words: string[], type: WizardProjectType) => {
  if (hasAny(words, ["release"]) && hasAny(words, ["control", "hub"])) return "Releasebeheercentrum";
  if (hasAny(words, ["docker", "tower", "unraid", "container"]) && hasAny(words, ["dashboard", "beheer", "control"])) return "Zelfgehost beheercentrum";
  if (hasAny(words, ["quest", "habit", "daily"])) return "App voor dagelijkse gewoontes";
  if (hasAny(words, ["documentation", "docs", "documentatie"]) && hasAny(words, ["repo", "ready", "design"])) return "Repositoryklare documentatietool";
  if (hasAny(words, ["extension", "browser", "capture", "context"])) return "Browserextensie voor webcontext";
  if (hasAny(words, ["api", "backend", "service"])) return "Backenddienst";
  if (hasAny(words, ["ai", "agent", "prompt", "llm"])) return "AI-platform";
  return labelFromType[type];
};

const createTitle = (seed: string, type: WizardProjectType) => {
  const cleaned = seed.trim().replace(/\s+/g, " ");
  const words = normalizeWords(cleaned);
  const matchedTitle = createMatchedTitle(words, type);
  if (matchedTitle !== labelFromType[type]) return matchedTitle;

  const firstClause = cleaned
    .split(/[:.!?]|\s[-–—]\s/)
    .find(Boolean)
    ?.trim() ?? "";
  const meaningfulWords = normalizeWords(firstClause)
    .filter((word) => !["a", "an", "the", "een", "de", "het", "voor", "for", "to", "that", "die", "dat", "with", "met", "and", "en"].includes(word))
    .slice(0, 5);

  if (meaningfulWords.length >= 2) return titleCase(meaningfulWords.join(" "));
  return `${labelFromType[type]} concept`;
};

export const createGuidedIdeaDirections = (input: string): GuidedIdeaDirection[] => {
  const baseInput = input.trim() || "Een nuttig project dat een echt probleem oplost met een duidelijke eerste versie.";
  const detectedType = detectProjectType(baseInput);
  const typeLabel = labelFromType[detectedType];
  const title = input.trim() ? createTitle(baseInput, detectedType) : `${typeLabel} concept`;

  const directions: GuidedIdeaDirection[] = [
    {
      id: "focused-mvp",
      title: `${title} — gerichte MVP`,
      description: `Begin met de kleinste bruikbare versie van ${typeLabel.toLowerCase()}. Houd de eerste oplevering klein, zodat ProjectBrain een helder ontwerp en uitvoerbare overdracht kan maken.`,
      projectType: detectedType,
      documentationDepth: "deep",
      targetAudience: "Eerste gebruikers die een duidelijke en betrouwbare basisversie nodig hebben.",
      primaryGoal: `Werk het idee uit tot een eerste werkende oplevering die de kernwaarde bewijst: ${baseInput}`,
      firstSlice: "Ontwerp en bouw de kleinste volledige flow die een gebruiker succesvol kan afronden.",
      whyItFits: [
        "Past wanneer het idee nog ruw is en snel gevalideerd moet worden.",
        "Houdt documentatie nuttig zonder het project onnodig zwaar te maken.",
        "Maakt de stap van verkenning naar eerste implementatietaak duidelijk.",
      ],
      risks: ["De eerste oplevering moet klein blijven.", "Extra functies wachten tot de kernflow bewezen is."],
    },
    {
      id: "professional-platform",
      title: `${title} — schaalbaar platform`,
      description: "Behandel het idee vanaf dag één als een serieus product. ProjectBrain werkt architectuur, beheer, kwaliteit en context uit vóór de implementatie start.",
      projectType: detectedType === "webapp" ? "ai-platform" : detectedType,
      documentationDepth: "full",
      targetAudience: "Gevorderde gebruikers, beheerders en toekomstige implementatie-agents.",
      primaryGoal: `Maak een onderhoudbare platformrichting met sterk projectgeheugen en veilige oplevering voor: ${baseInput}`,
      firstSlice: "Bouw de fundering: projectschil, kerngegevensmodel, eerste workflow en validatielus.",
      whyItFits: [
        "Past wanneer het project naar verwachting groot wordt.",
        "Maakt AI nuttiger door vooraf sterkere documentatie en context te leveren.",
        "Bereidt oplevering, testen en runtimebeheer vroeg voor.",
      ],
      risks: ["Kan zwaar voelen voor een kleine MVP.", "Vraagt strikte review om overmatige documentatie te voorkomen."],
    },
    {
      id: "research-first",
      title: `${title} — onderzoek en ontdekking`,
      description: "Gebruik ProjectBrain eerst als verkenningstool. Leg aannames, open vragen, onderzoek en functiekandidaten vast voordat je een bouwrichting kiest.",
      projectType: "documentation-knowledge-project",
      documentationDepth: "standard",
      targetAudience: "De projecteigenaar en medewerkers die samen bepalen wat eerst gebouwd moet worden.",
      primaryGoal: `Verhelder de kans, risico's, doelgroep en beste eerste functierichting voor: ${baseInput}`,
      firstSlice: "Maak een onderzoeksbrief, selecteer functiekandidaten en kies één implementatierichting.",
      whyItFits: [
        "Past wanneer het idee onzeker is of meerdere richtingen heeft.",
        "Voorkomt te vroege architectuurbeslissingen.",
        "Zet verkenning om in beoordeelbare projectkennis vóór de bouw start.",
      ],
      risks: ["Onderzoek kan eindeloos worden zonder beslismoment.", "Er moet een richting gekozen worden vóór de implementatie."],
    },
  ];

  return directions;
};

export const createWizardUrlFromDirection = (direction: GuidedIdeaDirection) => {
  const params = new URLSearchParams({
    source: "guided-start",
    name: direction.title,
    description: direction.description,
    projectType: direction.projectType,
    documentationDepth: direction.documentationDepth,
    targetAudience: direction.targetAudience,
    primaryGoal: direction.primaryGoal,
    firstSlice: direction.firstSlice,
  });
  return `/projects/new?${params.toString()}`;
};
