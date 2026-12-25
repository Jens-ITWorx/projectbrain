import type { Project } from "@/shared/lib/model";
import { getProjectAttentionSummary } from "@/shared/lib/projectAttention";

export type ProjectOperatingStepTone = "blocked" | "watch" | "active" | "ready";

export type ProjectOperatingStepSource =
  | "start"
  | "build-loop"
  | "release-gate"
  | "project-memory";

export type ProjectOperatingStep = {
  label: string;
  route: string;
  description: string;
  rationale: string;
  proof: string;
  phaseLabel: string;
  source: ProjectOperatingStepSource;
  sourceLabel: string;
  tone: ProjectOperatingStepTone;
  readinessScore: number;
  blockerCount: number;
  watchCount: number;
  validationCommands: string[];
};

/**
 * User-facing next-action resolver.
 *
 * ProjectBrain has many internal orchestration signals (build loop, release gates,
 * context reviews, repository shaping). Those remain available in technical
 * modules, but they no longer compete to hijack the ordinary user flow.
 *
 * The everyday priority is intentionally small:
 * 1. a real blocker;
 * 2. an explicit human decision;
 * 3. active work ProjectBrain is already performing;
 * 4. otherwise invite the next user intent.
 *
 * Repository findings are technical signals, not automatically a request for
 * human input. They are shown separately in project status and never fabricate
 * an attention count or replace the ordinary task flow.
 */
export const getProjectOperatingStep = (project: Project): ProjectOperatingStep => {
  const initiatives = project.initiatives ?? [];
  const localAttention = getProjectAttentionSummary({
    initiatives,
    reviewItems: project.starterReviewItems ?? [],
  });
  const liveAttentionCount = project.resourceCounts?.attentionItems;
  const attentionCount = liveAttentionCount ?? localAttention.total;
  const blockedDecisions = localAttention.blockedItems;
  const activeWork = initiatives.filter((initiative) => initiative.status === "active" || initiative.status === "planned");
  const blockerCount = blockedDecisions.length;
  const watchCount = 0;
  const readinessScore = Math.max(0, Math.min(100, project.health));

  if (blockerCount > 0) {
    return {
      label: "Blokkade bekijken",
      route: `/projects/${project.id}/attention`,
      description: "ProjectBrain kan een deel van het huidige werk niet veilig voortzetten zonder herstel of een expliciete beslissing.",
      rationale: "Een echte blokkade krijgt voorrang op nieuwe opdrachten, maar technische release- of buildchecks kapen de dagelijkse flow niet meer.",
      proof: "Open de blokkade om te zien wat ProjectBrain al geprobeerd heeft, wat veilig blijft en welke concrete beslissing of herstelactie nog nodig is.",
      phaseLabel: "Geblokkeerd",
      source: "project-memory",
      sourceLabel: "Projectstatus",
      tone: "blocked",
      readinessScore,
      blockerCount,
      watchCount,
      validationCommands: [],
    };
  }

  if (attentionCount > 0) {
    return {
      label: "Jouw aandacht bekijken",
      route: `/projects/${project.id}/attention`,
      description: `${attentionCount} ${attentionCount === 1 ? "punt wacht" : "punten wachten"} op jouw beslissing.`,
      rationale: "ProjectBrain onderbreekt alleen wanneer het de keuze niet verantwoord zelfstandig kan maken.",
      proof: "Na je beslissing kan ProjectBrain de normale uitvoering zelfstandig hervatten.",
      phaseLabel: "Jouw beslissing nodig",
      source: "project-memory",
      sourceLabel: "Jouw aandacht",
      tone: "watch",
      readinessScore,
      blockerCount,
      watchCount: Math.max(watchCount, attentionCount),
      validationCommands: [],
    };
  }

  if (activeWork.length > 0) {
    return {
      label: "Opdracht volgen",
      route: `/projects/${project.id}/workspace`,
      description: `ProjectBrain werkt aan ${activeWork[0]?.title ?? "de huidige opdracht"}. Je hoeft niets te doen zolang er geen beslissing nodig is.`,
      rationale: "Een lopende opdracht is de belangrijkste dagelijkse context; interne handoffs, contextpakketten en buildfasen blijven technische details.",
      proof: "De opdrachtcockpit toont voortgang, eventuele externe wachttijd en het uiteindelijke resultaat.",
      phaseLabel: "ProjectBrain werkt",
      source: "project-memory",
      sourceLabel: "Actief werk",
      tone: "active",
      readinessScore,
      blockerCount,
      watchCount,
      validationCommands: [],
    };
  }

  return {
    label: "Nieuwe opdracht geven",
    route: `/projects/${project.id}/workspace`,
    description: "Beschrijf wat je wilt bereiken. ProjectBrain bepaalt zelf de technische route en vraagt alleen om input wanneer dat echt nodig is.",
    rationale: "Er is geen actieve opdracht, expliciete beslissing of blokkade die de gebruiker eerst moet afhandelen.",
    proof: "ProjectBrain koppelt uitvoering, controles en resultaat automatisch terug aan dezelfde opdracht.",
    phaseLabel: "Klaar voor werk",
    source: "project-memory",
    sourceLabel: "Project",
    tone: "ready",
    readinessScore,
    blockerCount,
    watchCount,
    validationCommands: [],
  };
};
