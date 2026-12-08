export type ProductExperienceSeverity = "critical" | "high" | "medium" | "low";
export type ProductExperienceStatus = "fixed" | "active" | "watch";
export type ProductExperienceCategory = "orientation" | "start-flow" | "project-workspace" | "runtime-release" | "accessibility" | "mobile" | "trust" | "content-quality";
export type ProductExperienceAuditItem = {
  id: string;
  category: ProductExperienceCategory;
  severity: ProductExperienceSeverity;
  status: ProductExperienceStatus;
  title: string;
  detail: string;
  route: string;
  recommendedAction: string;
};

/**
 * Current product audit only. Historical audit findings belong in release/history
 * evidence; keeping every old item here as `fixed` made this release gate lie.
 */
export const productExperienceAuditItems: ProductExperienceAuditItem[] = [
  { id: "ux-current-001", category: "runtime-release", severity: "critical", status: "fixed", title: "Systeemdiagnose mixed health, release runbooks and stale deployment truth", detail: "Runtime Readiness had become a 120k+ operator page and still described manual Tower deployment after ProjectBrain moved to runnerless delivery.", route: "/projects/widefrog/runtime", recommendedAction: "Keep System Status capability-first and keep protected-main → signed webhook → exact validation → verified receipt as the only production delivery contract." },
  { id: "ux-current-002", category: "orientation", severity: "high", status: "fixed", title: "Home repeated human attention in multiple sections", detail: "Jouw aandacht appeared as the primary card, a needs-you lane and a later secondary list.", route: "/portfolio", recommendedAction: "Keep human attention in one canonical Home surface; operational lanes contain only running, recovery and recent delivery." },
  { id: "ux-current-003", category: "project-workspace", severity: "high", status: "fixed", title: "Project overview repeated canonical state and attention", detail: "The overview showed current work, then a second large attention dashboard and separate recent activity/result surfaces.", route: "/projects/widefrog", recommendedAction: "Keep one canonical current-state card with Nu, Hierna and Jij; recent outcomes live in one Recent section." },
  { id: "ux-current-004", category: "project-workspace", severity: "high", status: "fixed", title: "A new assignment could be entered before existing work was visible", detail: "Workspace showed the large request box before current work context, making duplicate scope easy to create.", route: "/projects/widefrog/workspace", recommendedAction: "Show current work before the request input and explain how a new instruction is prioritized without silently deleting existing work." },
  { id: "ux-current-005", category: "project-workspace", severity: "high", status: "fixed", title: "Auto Mode had two stacked dashboards", detail: "Operational state and Autonomous execution both repeated Now/Next/progress concepts.", route: "/projects/widefrog/auto", recommendedAction: "Use one controller view; keep roadmap, policies and raw events behind progressive disclosure." },
  { id: "ux-current-006", category: "content-quality", severity: "high", status: "fixed", title: "Results emphasized files and checks before outcomes", detail: "Changed-file counts and repeated evidence grids obscured what ProjectBrain actually improved.", route: "/projects/widefrog/results", recommendedAction: "Lead with outcome and delivery lifecycle; detailed evidence remains one click deeper." },
  { id: "ux-current-007", category: "orientation", severity: "high", status: "fixed", title: "Projects duplicated dashboard-level detail", detail: "Every project card could show health, domain, Auto, blockers, findings, timestamps and technical counters at once.", route: "/projects", recommendedAction: "Treat Projects as a dense searchable catalog with one dominant operating state plus one exception." },
  { id: "ux-current-008", category: "trust", severity: "high", status: "fixed", title: "Project Knowledge was storage-first", detail: "The knowledge screen led with entries, source types and confidence rather than current project truth.", route: "/projects/widefrog/knowledge", recommendedAction: "Keep goal, requirements, constraints, architecture and decisions first; sources and provenance remain supporting detail." },
  { id: "ux-current-009", category: "orientation", severity: "medium", status: "fixed", title: "Legacy Decisions remained a separate English CRUD module", detail: "Decisions duplicated the Project Knowledge mental model and used a legacy admin-style UI.", route: "/projects/widefrog/decisions", recommendedAction: "Route decisions into Project Knowledge instead of maintaining a second truth surface." },
  { id: "ux-current-010", category: "content-quality", severity: "medium", status: "fixed", title: "Activity valued completed CI jobs above project outcomes", detail: "Recent completed technical jobs could visually outrank meaningful delivered results.", route: "/projects/widefrog/activity", recommendedAction: "Show meaningful outcomes first; completed runner jobs remain technical execution evidence." },
  { id: "ux-current-011", category: "orientation", severity: "medium", status: "fixed", title: "Command palette exposed too many specialist concepts before search", detail: "Default Ctrl+K mixed daily actions with a long list of subsystem destinations.", route: "/projects/widefrog", recommendedAction: "Default to current project actions and next step; specialist entities appear when the user actually searches." },
  { id: "ux-current-012", category: "trust", severity: "medium", status: "fixed", title: "Settings described where capabilities lived instead of whether they worked", detail: "Labels such as Database and Platformbeheer did not communicate live health.", route: "/settings", recommendedAction: "Show database, repository, runner and Auto capability health directly when live probes are available." },
  { id: "ux-current-013", category: "project-workspace", severity: "medium", status: "fixed", title: "Project sorting contract and implementation had drifted", detail: "The prior audit claimed health/blocker sorting while the actual page only supported recommended, recent and name.", route: "/projects", recommendedAction: "Keep health and blocker sorting implemented and contract-tested." },
  { id: "ux-watch-001", category: "mobile", severity: "medium", status: "watch", title: "Dense technical surfaces still need real-device observation", detail: "Responsive hierarchy is substantially improved, but System Status, Knowledge and long activity histories should remain under real mobile observation after deployment.", route: "/portfolio", recommendedAction: "Treat mobile density regressions as current findings instead of silently marking them fixed." },
  { id: "ux-watch-002", category: "trust", severity: "medium", status: "watch", title: "Operational copy can drift when deployment architecture changes", detail: "The runnerless migration exposed how quickly runbook text can become stale compared with the actual controller contract.", route: "/projects/widefrog/runtime", recommendedAction: "Prefer live capability facts and small normative contracts over embedded shell runbooks; re-audit after delivery-controller changes." },
];

export const productExperienceCategoryLabels: Record<ProductExperienceCategory, string> = {
  orientation: "Oriëntatie",
  "start-flow": "Startflow",
  "project-workspace": "Projectflow",
  "runtime-release": "Runtime & release",
  accessibility: "Toegankelijkheid",
  mobile: "Mobiel",
  trust: "Waarheid & vertrouwen",
  "content-quality": "Informatiekwaliteit",
};

export const getProductExperienceAuditSummary = () => {
  const activeItems = productExperienceAuditItems.filter((item) => item.status === "active");
  const fixedItems = productExperienceAuditItems.filter((item) => item.status === "fixed");
  const watchItems = productExperienceAuditItems.filter((item) => item.status === "watch");
  const criticalActive = activeItems.filter((item) => item.severity === "critical");
  const highActive = activeItems.filter((item) => item.severity === "high");
  return {
    total: productExperienceAuditItems.length,
    active: activeItems.length,
    fixed: fixedItems.length,
    watch: watchItems.length,
    criticalActive: criticalActive.length,
    highActive: highActive.length,
    releaseBlocking: criticalActive.length + highActive.length,
    completionPercent: Math.round((fixedItems.length / productExperienceAuditItems.length) * 100),
  };
};
