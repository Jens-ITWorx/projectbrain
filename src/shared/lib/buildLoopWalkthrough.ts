import type { Project } from "@/shared/lib/model";
import {
  BuildLoopPhase,
  getBuildLoopStatus,
  hasLinkedRepositoryEvidence,
} from "@/shared/lib/buildLoop";

export type BuildLoopWalkthroughStepId =
  | "start-project"
  | "add-sources-or-repo-intake"
  | "review-context"
  | "configure-skills"
  | "shape-repo"
  | "create-delivery-package"
  | "create-codex-handoff"
  | "review-impact"
  | "create-session-pack"
  | "execute-in-codex"
  | "add-execution-feedback"
  | "continue-next-loop";

export type BuildLoopWalkthroughStatus = "done" | "current" | "next" | "blocked";

export type BuildLoopWalkthroughStep = {
  id: BuildLoopWalkthroughStepId;
  label: string;
  what: string;
  why: string;
  moduleId: BuildLoopModuleId;
  route: string;
  cta: string;
  status: BuildLoopWalkthroughStatus;
  blockers: string[];
};

export type BuildLoopModuleId =
  | "source-library"
  | "review-queue"
  | "codex-skills"
  | "repo-builder"
  | "codex-handoffs"
  | "session-packs"
  | "execution-feedback"
  | "build-loop"
  | "execution-center"
  | "history"
  | "audit-center"
  | "workspace"
  | "projects";

export type BuildLoopModuleExplanation = {
  title: string;
  useWhen: string;
  outputs: string;
  nextStep: string;
};

const active = <T extends { archived?: boolean; status?: string }>(items: T[] | undefined) =>
  (items ?? []).filter((item) => !item.archived && item.status !== "archived");

const hasContext = (project: Project) =>
  Boolean(
    project.firstRun ||
      hasLinkedRepositoryEvidence(project) ||
      (project.resourceCounts?.sources ?? 0) > 0 ||
      (project.resourceCounts?.documentation ?? 0) > 0 ||
      (project.resourceCounts?.contextPacks ?? 0) > 0 ||
      active(project.sourceLibrary).length ||
      (project.starterDocumentationItems ?? []).length ||
      (project.starterContextPacks ?? []).length ||
      project.workspaceState?.primaryObjective,
  );

const activeReviews = (project: Project) => active(project.handoffReviews);
const activeHandoffs = (project: Project) => active(project.codexHandoffs);
const activeFeedback = (project: Project) => active(project.codexExecutionFeedback);
const activeRepoIntakes = (project: Project) => active(project.repositoryIntakes);
const activeDeliveryPackages = (project: Project) => active(project.repoDeliveryPackages);

export const getPendingProjectReviewCount = (project: Project) =>
  project.resourceCounts?.pendingReviews ??
  (project.starterReviewItems ?? []).filter((item) => item.attribution?.approvalState === "pending").length;

export const getBuildLoopModuleExplanation = (moduleId: BuildLoopModuleId): BuildLoopModuleExplanation => {
  const explanations: Record<BuildLoopModuleId, BuildLoopModuleExplanation> = {
    "source-library": {
      title: "Bronnen",
      useWhen: "originele documenten, links, notities, screenshots of repositorymateriaal in het projectgeheugen moeten komen.",
      outputs: "Bronrecords klaar voor beoordeling, uitgehaalde mediatips en contextinvoer.",
      nextStep: "Zet belangrijk bronmateriaal in de wachtrij voor Beoordelingen of gebruik het om contextpakketten samen te stellen.",
    },
    "review-queue": {
      title: "Review Queue",
      useWhen: "gegenereerde of geïmporteerde informatie menselijke goedkeuring nodig heeft voordat ze vastgestelde projectkennis wordt.",
      outputs: "Goedgekeurde, bewerkte, samengevoegde, omgezette of afgewezen projectkennis.",
      nextStep: "Goedgekeurde kennis kan de werkruimte, documentatie, contextpakketten en repositoryplanning voeden.",
    },
    "codex-skills": {
      title: "Uitvoeringsprofielen",
      useWhen: "een project herbruikbare bouwprofielen, controlecommando's en kwaliteitspoorten nodig heeft.",
      outputs: "Actieve profielblokken voor de Repositorybouwer, de Promptbouwer, Uitvoering en Codex-overdrachten.",
      nextStep: "Schakel de aanbevolen profielen in en vorm dan de repository of genereer een overdracht.",
    },
    "repo-builder": {
      title: "Repositorybouwer",
      useWhen: "het project repository-intake, funderingsopzet, uitbreidingsplanning, leveringspakketten of momentopnamen van de repositorystatus nodig heeft.",
      outputs: "Repository-intake, blauwdrukken, uitbreidingsbriefings, leveringspakketten, werkplannen, repositorymomentopnamen en kandidaat-overdrachten.",
      nextStep: "Maak een leveringspakket en zet het om in een Codex-overdracht.",
    },
    "codex-handoffs": {
      title: "Overdrachten",
      useWhen: "een leveringspakket of repositoryhiaat een afgebakende Codex-instructie moet worden.",
      outputs: "Kopieerbare Codex-prompts, toegestane bestanden, controlematrix, rollbackplan en gesimuleerde impactbeoordelingen.",
      nextStep: "Beoordeel de impact, voer de goedgekeurde prompt uit in Codex en leg dan het uitvoeringsresultaat vast.",
    },
    "session-packs": {
      title: "Sessiepakketten",
      useWhen: "een goedgekeurde overdracht een gecontroleerd Codex-sessiebundel nodig heeft.",
      outputs: "Markdown/JSON-sessiepakket met overdracht, impactbeoordeling, profielen, controle, rollback en feedbacksjabloon.",
      nextStep: "Voer de sessie uit in Codex en plak het eindrapport in Uitvoeringsresultaat.",
    },
    "execution-feedback": {
      title: "Uitvoeringsresultaat",
      useWhen: "Gebruik dit nadat Codex heeft gemeld wat er veranderd is, welke commando's draaiden en wat nog openstaat.",
      outputs: "Door de gebruiker aangeleverd uitvoeringsbewijs, beweringen over gewijzigde bestanden, controleresultaten, vervolghiaten en vervolgoverdrachten.",
      nextStep: "Keur het bewijs goed of maak een vervolgoverdracht voor openstaande problemen.",
    },
    "build-loop": {
      title: "Uitvoeringscyclus",
      useWhen: "je de ene cockpit voor de repositorycyclus nodig hebt.",
      outputs: "Huidige fase, volgende actie, risico's, controledekking, profieldekking en voortgang van de rondleiding.",
      nextStep: "Open de aanbevolen module en ga verder met de cyclus.",
    },
    "execution-center": {
      title: "Uitvoering",
      useWhen: "gepland werk in volgorde moet worden gezet als implementatietaken en poorten van het systeem.",
      outputs: "Uitvoeringsbriefings, taakvoorbeelden, controlepoorten en werksessiecontext.",
      nextStep: "Gebruik Overdrachten voor werk dat de repository wijzigt en geef daarna feedback terug.",
    },
    history: {
      title: "Geschiedenis",
      useWhen: "je de tijdlijn van goedgekeurde beslissingen, overdrachten, feedback en repositoryartefacten nodig hebt.",
      outputs: "Traceerbare projectgebeurtenissen en een auditvriendelijke buildgeschiedenis.",
      nextStep: "Gebruik de laatste gebeurtenis om de volgende actie in de Uitvoeringscyclus te bepalen.",
    },
    "audit-center": {
      title: "Waarvoor dient de audit?",
      useWhen: "blokkades, gereedheidshiaten of releaserisicosignalen in één overzicht moeten.",
      outputs: "Auditbevindingen, gereedheidsscores, modulblokkades en hints voor regressiecontroles.",
      nextStep: "Los bevindingen met hoog risico op via modules van de Uitvoeringscyclus.",
    },
    workspace: {
      title: "Werkruimte",
      useWhen: "Gebruik dit als dagelijkse uitvalsbasis voor projectcontext en huidige focus.",
      outputs: "Actief doel, toegang tot contextpakketten, focusstatus en ingangen naar de Uitvoeringscyclus.",
      nextStep: "Ga verder met de Uitvoeringscyclus of open de module die bij de huidige focus past.",
    },
    projects: {
      title: "Projecten",
      useWhen: "Gebruik dit om een nieuw project te starten of te kiezen welk projectgeheugen je voortzet.",
      outputs: "Projectkeuze, volgende actie en één gezamenlijke ingang tot de startflow.",
      nextStep: "Open Start voor een nieuw project of Uitvoeringscyclus voortzetten voor een bestaand project.",
    },
  };
  return explanations[moduleId];
};

const phaseStepMap: Record<BuildLoopPhase, BuildLoopWalkthroughStepId> = {
  start: "start-project",
  context: "add-sources-or-repo-intake",
  "repo-intake": "add-sources-or-repo-intake",
  "repo-shaping": "shape-repo",
  handoff: "create-codex-handoff",
  "impact-review": "review-impact",
  execution: "execute-in-codex",
  feedback: "add-execution-feedback",
  "follow-up": "continue-next-loop",
  stable: "continue-next-loop",
};

const getRawStepState = (project: Project, stepId: BuildLoopWalkthroughStepId) => {
  const handoffs = activeHandoffs(project);
  const reviews = activeReviews(project);
  const feedback = activeFeedback(project);
  const shaped = active(project.repoBlueprints).length || active(project.repoExpansionBriefs).length || active(project.repoStateSnapshots).length || active(project.repoWorkPlans).length;
  const approvedReview = reviews.some((review) => review.decision === "approved");
  const acceptedFeedback = feedback.some((item) => item.evidenceStatus === "accepted");
  switch (stepId) {
    case "start-project":
      return Boolean(project.firstRun || project.workspaceState || project.dna);
    case "add-sources-or-repo-intake":
      return hasContext(project) && (hasLinkedRepositoryEvidence(project) || active(project.sourceLibrary).length > 0 || activeRepoIntakes(project).length > 0 || Boolean(project.firstRun));
    case "review-context":
      return getPendingProjectReviewCount(project) === 0;
    case "configure-skills":
      return (project.resourceCounts?.enabledSkills ?? 0) > 0 || (project.codexSkills ?? []).some((item) => item.enabled);
    case "shape-repo":
      return Boolean(shaped || activeRepoIntakes(project).length);
    case "create-delivery-package":
      return activeDeliveryPackages(project).length > 0;
    case "create-codex-handoff":
      return handoffs.length > 0;
    case "review-impact":
      return reviews.length > 0;
    case "create-session-pack":
      return (project.codexSessionPacks ?? []).some((pack) => !pack.archived);
    case "execute-in-codex":
      return approvedReview;
    case "add-execution-feedback":
      return feedback.length > 0;
    case "continue-next-loop":
      return acceptedFeedback;
  }
};

export const getBuildLoopStepStatus = (project: Project, stepId: BuildLoopWalkthroughStepId): BuildLoopWalkthroughStatus => {
  if (getRawStepState(project, stepId)) return "done";
  const current = phaseStepMap[getBuildLoopStatus(project).phase];
  if (current === stepId) return "current";
  const steps = buildStepDefinitions(project);
  const index = steps.findIndex((step) => step.id === stepId);
  const firstOpen = steps.findIndex((step) => !getRawStepState(project, step.id));
  if (index === firstOpen) return "next";
  return index > firstOpen ? "blocked" : "next";
};

const buildStepDefinitions = (project: Project): Omit<BuildLoopWalkthroughStep, "status">[] => [
  {
    id: "start-project",
    label: "Project starten",
    what: "Leg richting, projectopzet, repositoryprofiel en het eerste deel vast.",
    why: "Een project heeft een stabiel geheugen nodig voordat repositorywerk nuttig is.",
    moduleId: "projects",
    route: project.id ? `/projects/${project.id}/workspace` : "/start",
    cta: "Uitvoeringscyclus voortzetten",
    blockers: [],
  },
  {
    id: "add-sources-or-repo-intake",
    label: "Bronnen of repository-intake toevoegen",
    what: "Bewaar origineel materiaal of importeer bewijs van de repositorystatus.",
    why: "Codex-instructies worden veiliger als ze starten vanuit bewaarde context.",
    moduleId: activeRepoIntakes(project).length ? "repo-builder" : "source-library",
    route: activeRepoIntakes(project).length ? `/projects/${project.id}/repo-builder#repository-intake` : `/projects/${project.id}/source-library`,
    cta: activeRepoIntakes(project).length ? "Repositorystatus importeren" : "Bronmateriaal toevoegen",
    blockers: hasContext(project) ? [] : ["Er is nog geen bronmateriaal, startcontext, gekoppelde Git-repository of repository-intake beschikbaar."],
  },
  {
    id: "review-context",
    label: "Context beoordelen",
    what: "Keur kandidaatkennis goed, bewerk, voeg samen of zet om.",
    why: "ProjectBrain houdt gegenereerde of geïmporteerde kennis beoordelingsveilig voordat ze de vastgestelde projectkennis raakt.",
    moduleId: "review-queue",
    route: `/projects/${project.id}/review-queue`,
    cta: "Openstaande items beoordelen",
    blockers: getPendingProjectReviewCount(project) > 0 ? [] : ["Er zijn nog geen openstaande items om te beoordelen."],
  },
  {
    id: "configure-skills",
    label: "Profielen instellen",
    what: "Schakel herbruikbare Codex-bouwprofielen in voor het project.",
    why: "Profielen brengen controlecommando's, promptinstructies en kwaliteitschecklists mee naar overdrachten.",
    moduleId: "codex-skills",
    route: `/projects/${project.id}/skills`,
    cta: "Profielen instellen",
    blockers: [],
  },
  {
    id: "shape-repo",
    label: "Repository vormgeven",
    what: "Maak of ververs repository-intake, blauwdrukken, uitbreidingsbriefings, werkplannen en repositorymomentopnamen.",
    why: "Zo wordt brede context een concrete repositorystructuur met bekende hiaten.",
    moduleId: "repo-builder",
    route: `/projects/${project.id}/repo-builder`,
    cta: "Repository vormgeven",
    blockers: hasLinkedRepositoryEvidence(project) || active(project.sourceLibrary).length || activeRepoIntakes(project).length || project.firstRun ? [] : ["Voeg eerst bronmateriaal of repositorystatus toe."],
  },
  {
    id: "create-delivery-package",
    label: "Leveringspakket maken",
    what: "Bundel bestanden, uitvoeringsstappen, controlecommando's en rollbacknotities.",
    why: "Leveringspakketten vormen de brug van planning naar een afgebakende Codex-overdracht.",
    moduleId: "repo-builder",
    route: `/projects/${project.id}/repo-builder`,
    cta: "Leveringspakket maken",
    blockers: active(project.repoBlueprints).length || active(project.repoExpansionBriefs).length || active(project.repoStateSnapshots).length ? [] : ["De artefacten voor repository vormgeven zijn nog niet klaar."],
  },
  {
    id: "create-codex-handoff",
    label: "Codex-overdracht maken",
    what: "Zet het pakket of repositoryhiaat om in een kopieerbare Codex-prompt.",
    why: "Overdrachten maken scope, toegestane bestanden, controle, rollback en rapportformaat expliciet.",
    moduleId: "codex-handoffs",
    route: `/projects/${project.id}/handoffs`,
    cta: "Codex-overdracht maken",
    blockers: activeDeliveryPackages(project).length ? [] : ["Maak een leveringspakket voordat je een overdracht genereert."],
  },
  {
    id: "review-impact",
    label: "Impact beoordelen",
    what: "Bekijk gesimuleerde bestandsimpact, risico, waarborgen, controledekking en rollbackdekking.",
    why: "De uitvoering mag pas starten als de overdracht op impactbereik is beoordeeld.",
    moduleId: "codex-handoffs",
    route: `/projects/${project.id}/handoffs`,
    cta: "Impact beoordelen",
    blockers: activeHandoffs(project).length ? [] : ["Maak eerst een Codex-overdracht."],
  },
  {
    id: "create-session-pack",
    label: "Sessiepakket maken",
    what: "Bundel de overdracht, beoordeling, profielen, controleplan, rollbacknotities, repositorybewijs en feedbacksjabloon.",
    why: "Dit wordt de gecontroleerde invoer voor de Codex-buildsessie en maakt feedback makkelijker te beoordelen.",
    moduleId: "session-packs",
    route: `/projects/${project.id}/session-packs`,
    cta: "Sessiepakket maken",
    blockers: activeReviews(project).some((review) => review.decision === "approved") ? [] : ["Keur de impact van de overdracht goed of beoordeel die voordat je de sessie verpakt."],
  },
  {
    id: "execute-in-codex",
    label: "Uitvoeren in Codex",
    what: "Voer het goedgekeurde sessiepakket uit in Codex en bewaar het eindrapport.",
    why: "ProjectBrain volgt het beoogde werk; uitvoeringsbewijs moet terugkomen uit de echte buildsessie.",
    moduleId: "execution-center",
    route: `/projects/${project.id}/execution`,
    cta: "Uitvoering openen",
    blockers: activeReviews(project).some((review) => review.decision === "approved") ? [] : ["Keur een impactbeoordeling goed vóór de uitvoering."],
  },
  {
    id: "add-execution-feedback",
    label: "Uitvoeringsresultaat toevoegen",
    what: "Plak het eindrapport van Codex, gewijzigde bestanden, controleuitvoer, waarschuwingen en resterende risico's.",
    why: "Uitvoeringsresultaat is het bewijs dat de cyclus sluit of voortzet.",
    moduleId: "execution-feedback",
    route: `/projects/${project.id}/execution-feedback`,
    cta: "Uitvoeringsresultaat toevoegen",
    blockers: activeReviews(project).some((review) => review.decision === "approved") ? [] : ["Voer eerst een goedgekeurde Codex-overdracht uit."],
  },
  {
    id: "continue-next-loop",
    label: "Volgende cyclus voortzetten",
    what: "Keur bewijs goed, open de geschiedenis of maak een vervolgoverdracht voor openstaande problemen.",
    why: "De uitvoeringscyclus wordt nuttig wanneer elke ronde de volgende, veiligere ronde voedt.",
    moduleId: "build-loop",
    route: `/projects/${project.id}/build-loop`,
    cta: "Uitvoeringscyclus voortzetten",
    blockers: activeFeedback(project).length ? [] : ["Voeg uitvoeringsresultaat toe voordat je de cyclus sluit."],
  },
];

export const getFirstTimeBuildLoopSteps = (project: Project): BuildLoopWalkthroughStep[] =>
  buildStepDefinitions(project).map((step) => ({
    ...step,
    status: getBuildLoopStepStatus(project, step.id),
  }));

export const getNextBeginnerAction = (project: Project) => {
  const steps = getFirstTimeBuildLoopSteps(project);
  return steps.find((step) => step.status === "current") ?? steps.find((step) => step.status === "next") ?? steps.at(-1);
};

export const getBuildLoopEmptyState = (project: Project) => {
  const next = getNextBeginnerAction(project);
  const status = getBuildLoopStatus(project);
  if (status.phase === "repo-intake") {
    return {
      title: "Begin met repositorybewijs",
      description: "Dit lijkt een project met een bestaande repository. Importeer een structuur, manifest, pakketbestand of repositorynotities voordat je leveringspakketten vormgeeft.",
      cta: "Repositorystatus importeren",
      route: `/projects/${project.id}/repo-builder#repository-intake`,
    };
  }
  if (!status.skillCoverage.activeCount) {
    return {
      title: "Stel profielen in voor de eerste uitvoeringscyclus",
      description: "Profielen voegen herbruikbare instructies, controlecommando's en kwaliteitscontroles toe aan repositorypakketten en overdrachten.",
      cta: "Profielen instellen",
      route: `/projects/${project.id}/skills`,
    };
  }
  return {
    title: next?.label ?? "Uitvoeringscyclus voortzetten",
    description: next?.why ?? status.recommendedAction.description,
    cta: next?.cta ?? status.recommendedAction.label,
    route: next?.route ?? status.recommendedAction.route,
  };
};

export const formatBuildLoopWalkthroughMarkdown = (project: Project) => {
  const steps = getFirstTimeBuildLoopSteps(project);
  const next = getNextBeginnerAction(project);
  return [
    `# ${project.name} First-Time Build Loop Walkthrough`,
    "",
    `Huidige actie voor beginners: ${next?.label ?? "Uitvoeringscyclus voortzetten"}`,
    next ? `Route: ${next.route}` : "",
    "",
    "## Steps",
    ...steps.flatMap((step, index) => [
      `### ${index + 1}. ${step.label}`,
      `Status: ${step.status}`,
      `Module: ${getBuildLoopModuleExplanation(step.moduleId).title}`,
      `CTA: ${step.cta}`,
      `What: ${step.what}`,
      `Why: ${step.why}`,
      `Route: ${step.route}`,
      step.blockers.length ? `Blockers: ${step.blockers.join("; ")}` : "Blokkades: geen",
      "",
    ]),
  ].join("\n");
};
