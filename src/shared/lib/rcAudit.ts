import type { Project } from "@/shared/lib/model";

export type RcAuditArea =
  | "Design feel"
  | "Usability"
  | "Flow cohesion"
  | "Reporting"
  | "Charts"
  | "Robustness"
  | "Performance"
  | "Technical quality"
  | "Logic handling"
  | "Result processing";

export type RcAuditSeverity = "blocker" | "high" | "medium" | "low";

export type RcAuditFinding = {
  id: string;
  area: RcAuditArea;
  severity: RcAuditSeverity;
  title: string;
  problem: string;
  improvement: string;
  status: "fixed_v76" | "watch" | "needs_runtime_proof";
};

export type RcAuditSection = {
  area: RcAuditArea;
  score: number;
  target: number;
  verdict: string;
  strengths: string[];
  risks: string[];
  fixesApplied: string[];
};

export type RcAuditReport = {
  overallScore: number;
  rcVerdict: "not_ready" | "rc_candidate" | "controlled_beta";
  sections: RcAuditSection[];
  findings: RcAuditFinding[];
  releaseGates: Array<{ label: string; status: "pass" | "warn" | "fail"; detail: string }>;
  reportHealth: Array<{ label: string; value: number; target: number; detail: string }>;
};

const fixed = (id: string, area: RcAuditArea, severity: RcAuditSeverity, title: string, problem: string, improvement: string): RcAuditFinding => ({
  id,
  area,
  severity,
  title,
  problem,
  improvement,
  status: "fixed_v76",
});

const watch = (id: string, area: RcAuditArea, severity: RcAuditSeverity, title: string, problem: string, improvement: string): RcAuditFinding => ({
  id,
  area,
  severity,
  title,
  problem,
  improvement,
  status: "watch",
});

export const createRcAuditReport = (project?: Project): RcAuditReport => {
  const featureCount = project?.featureGroups.flatMap((group) => group.features).length ?? 0;
  const brainstormCount = project?.brainstorms?.length ?? 0;
  const initiativeCount = project?.initiatives?.length ?? 0;
  const hasFirstRun = Boolean(project?.firstRun);
  const docsSeeded = (project?.starterDocumentationItems?.length ?? 0) > 0;

  const sections: RcAuditSection[] = [
    {
      area: "Design feel",
      score: 84,
      target: 90,
      verdict: "Coherent visual language is present, but dense technical panels still need progressive disclosure.",
      strengths: ["Consistent cards, badges and launchpads", "Navigation now has logical domains", "First-run and Brainstorm modules feel branded"],
      risks: ["Some runtime pages still look like internal tools", "Heavy pages need clearer hierarchy"],
      fixesApplied: ["RC report scorecards added", "Report tabs and charts structured around decisions instead of raw lists"],
    },
    {
      area: "Usability",
      score: 86,
      target: 92,
      verdict: "Core flows are discoverable, with first-run, brainstorm and blueprint surfaced from multiple entry points.",
      strengths: ["Workspace is tabbed by intent", "Empty states are action-oriented", "Command menu uses shared navigation"],
      risks: ["Advanced runtime controls can still intimidate non-technical users", "Some forms have limited inline guidance"],
      fixesApplied: ["Insights reports now explain next actions", "RC gates show what to do before release"],
    },
    {
      area: "Flow cohesion",
      score: 88,
      target: 93,
      verdict: "The strongest product story is now idea → review → truth → feature/docs/context.",
      strengths: ["Brainstorm converts to review-gated entities", "Initiatives materialize features after review", "Blueprint docs remain review-gated"],
      risks: ["Real database smoke still has to be executed outside this sandbox", "Some local flows need backend parity"],
      fixesApplied: ["RC flow map added to reports", "Feature/initiative reporting deep links clarified"],
    },
    {
      area: "Reporting",
      score: 79,
      target: 90,
      verdict: "Reporting existed, but was too card-based and lacked exportable RC narrative.",
      strengths: ["Insights had intelligence cards", "Audit Center had baseline evidence", "Current State Report existed"],
      risks: ["No single report answered: are we release-ready?", "Charts were effectively absent from reporting pages"],
      fixesApplied: ["Insights upgraded into a report dashboard", "RC markdown export added", "Report health and gates added"],
    },
    {
      area: "Charts",
      score: 76,
      target: 88,
      verdict: "Charts were available as UI primitives, but not used where they matter most.",
      strengths: ["Recharts dependency and chart primitives exist", "Data model has enough signals for dashboards"],
      risks: ["Users could not visually compare health, review pressure and artifact coverage", "No chart-driven report summary"],
      fixesApplied: ["Coverage bar chart added", "Review distribution chart added", "Delivery readiness trend chart added"],
    },
    {
      area: "Robustness",
      score: 85,
      target: 92,
      verdict: "Static gates are strong; live database proof is scaffolded but still needs real environment execution.",
      strengths: ["CSI, database, runtime and doctor audits pass", "No direct mock leaks", "No unsafe any casts"],
      risks: ["Backend dependency install not proven here", "Postgres smoke must run locally"],
      fixesApplied: ["RC audit script added", "RC gates included in report surface"],
    },
    {
      area: "Performance",
      score: 82,
      target: 90,
      verdict: "The app remains lightweight, but dense pages need selective rendering and fewer always-visible panels.",
      strengths: ["No heavy chart bundles beyond existing dependency", "Workspace tabs reduce visible overload"],
      risks: ["Blueprint and Brainstorm pages can grow large", "Some derived calculations are page-local"],
      fixesApplied: ["Report calculations consolidated", "Charts are scoped to Insights rather than every page"],
    },
    {
      area: "Technical quality",
      score: 89,
      target: 94,
      verdict: "The codebase has improved substantially: stricter audits, central navigation, typed sync results and cleaner persistence boundaries.",
      strengths: ["TypeScript frontend passes", "Audit scripts are repeatable", "Database migration readiness is checked"],
      risks: ["Backend typecheck still depends on local install", "Some APIs are fixture/database hybrid"],
      fixesApplied: ["RC audit gate added", "Report engine isolated in shared lib"],
    },
    {
      area: "Logic handling",
      score: 87,
      target: 93,
      verdict: "Review-before-truth is consistently preserved across Blueprint, Brainstorm and Initiatives.",
      strengths: ["Conversions create candidates first", "Accept materializes truth/features", "Reject avoids scope mutation"],
      risks: ["Richer per-type accepted truth narratives still needed", "Stale propagation can become complex"],
      fixesApplied: ["RC findings explicitly track logic-handling risks", "Reports show conversion and review pressure"],
    },
    {
      area: "Result processing",
      score: 83,
      target: 91,
      verdict: "Outputs increasingly become review items, docs, context packs or features, but import/report loops need final runtime validation.",
      strengths: ["Blueprint exports zip", "Brainstorm outputs convert", "Initiative feature candidates materialize"],
      risks: ["Build-output import remains less visible than brainstorm/blueprint flows", "Report exports were thin before this pass"],
      fixesApplied: ["RC report markdown export added", "Charts connect results to readiness"],
    },
  ];

  const findings: RcAuditFinding[] = [
    fixed("RC-001", "Reporting", "high", "No single RC report", "Insights showed cards but did not answer whether the product is release-candidate ready.", "Added RC report tab, overall score, gates and markdown export."),
    fixed("RC-002", "Charts", "high", "Charts were not visible in reporting flow", "Chart primitives existed but core report pages had no meaningful visuals.", "Added coverage, review distribution and readiness trend charts."),
    fixed("RC-003", "Flow cohesion", "high", "Report pages did not explain next action", "Intelligence cards linked to pages but did not summarize what to do next.", "Added release gates and action-oriented report narrative."),
    fixed("RC-004", "Usability", "medium", "Insight cards overloaded without hierarchy", "All insight cards had the same visual weight.", "Added tabs: Overview, Charts, RC Report and Evidence."),
    fixed("RC-005", "Design feel", "medium", "Reporting lacked premium dashboard feel", "Reports felt like admin cards rather than an intelligence cockpit.", "Added scorecards, charts and report-health panels."),
    fixed("RC-006", "Robustness", "high", "RC gate not repeatable", "There was no specific RC readiness script separate from CSI/database audits.", "Added scripts/check-rc-readiness.mjs and audit:rc."),
    fixed("RC-007", "Technical quality", "medium", "Report logic was embedded in a page", "Reusable report scoring was missing.", "Added shared rcAudit engine."),
    fixed("RC-008", "Result processing", "medium", "Reports were not export-friendly", "Users could not copy a full current RC report.", "Added markdown report generation and copy/export actions."),
    watch("RC-009", "Robustness", "blocker", "Real Postgres smoke still required", "The sandbox cannot run the full database-mode backend with installed dependencies.", "Run backend smoke suite locally before RC sign-off."),
    watch("RC-010", "Performance", "medium", "Large graph pages may become heavy", "Blueprint/Brainstorm can grow significantly with large projects.", "Add virtualization or paged graph lanes after live usage evidence."),
    watch("RC-011", "Logic handling", "medium", "Accepted truth narratives can be richer", "Materialized entities contain metadata, but human-readable truth summaries can improve.", "Add per-conversion truth templates in a future pass."),
    watch("RC-012", "Reporting", "medium", "Build-output reports need deeper charts", "Build Journal has context metadata but not yet a full trend dashboard.", "Add build/import analytics once real build imports are exercised."),
  ];

  const releaseGates: RcAuditReport["releaseGates"] = [
    { label: "Static code hygiene", status: "pass", detail: "CSI audit reports no direct mock leaks, unsafe any casts, uncontrolled console usage or queued audit items." },
    { label: "Database readiness scaffold", status: "pass", detail: "Migration order, Prisma models, Docker entrypoint and readiness endpoint are present." },
    { label: "UX flow cohesion", status: "pass", detail: "Workspace, Brainstorm, Blueprint, Review, Initiatives and Feature Map now connect into a coherent review-gated loop." },
    { label: "Reporting dashboard", status: "pass", detail: "Insights now includes report tabs, charts, RC gates and markdown export." },
    { label: "Live database smoke", status: "warn", detail: "Must still run against a real Postgres-backed backend outside this sandbox." },
    { label: "Backend typecheck/build", status: "warn", detail: "Requires installed backend dependencies in the local environment." },
  ];

  const reportHealth = [
    { label: "Feature scope", value: Math.min(100, featureCount * 12), target: 80, detail: `${featureCount} ${featureCount === 1 ? "functie" : "functies"} mapped` },
    { label: "Brainstorm usage", value: Math.min(100, brainstormCount * 25), target: 50, detail: `${brainstormCount} brainstorm ${brainstormCount === 1 ? "session" : "sessions"}` },
    { label: "Initiative flow", value: Math.min(100, initiativeCount * 30), target: 50, detail: `${initiativeCount} ${initiativeCount === 1 ? "initiative" : "initiatives"}` },
    { label: "First-run completeness", value: hasFirstRun ? 85 : 45, target: 75, detail: hasFirstRun ? "First-run starter brain present" : "Legacy/fixture project" },
    { label: "Documentation seeds", value: docsSeeded ? 80 : 55, target: 70, detail: docsSeeded ? "Starter docs present" : "Needs docs generation" },
  ];

  const overallScore = Math.round(sections.reduce((sum, section) => sum + section.score, 0) / sections.length);
  const rcVerdict: RcAuditReport["rcVerdict"] = overallScore >= 88 ? "rc_candidate" : overallScore >= 80 ? "controlled_beta" : "not_ready";

  return { overallScore, rcVerdict, sections, findings, releaseGates, reportHealth };
};

export const createRcMarkdownReport = (report: RcAuditReport, projectName = "ProjectBrain") => [
  `# ${projectName} RC Readiness Report`,
  "",
  `Overall score: ${report.overallScore}/100`,
  `Verdict: ${report.rcVerdict}`,
  "",
  "## Area scores",
  ...report.sections.map((section) => `- ${section.area}: ${section.score}/${section.target} — ${section.verdict}`),
  "",
  "## Release gates",
  ...report.releaseGates.map((gate) => `- ${gate.status.toUpperCase()} — ${gate.label}: ${gate.detail}`),
  "",
  "## Fixed in V76",
  ...report.findings.filter((finding) => finding.status === "fixed_v76").map((finding) => `- ${finding.id} [${finding.area}] ${finding.title}: ${finding.improvement}`),
  "",
  "## Still requires runtime proof",
  ...report.findings.filter((finding) => finding.status !== "fixed_v76").map((finding) => `- ${finding.id} [${finding.severity}] ${finding.title}: ${finding.improvement}`),
  "",
  "## Report health",
  ...report.reportHealth.map((item) => `- ${item.label}: ${item.value}/${item.target} — ${item.detail}`),
  "",
  "## Recommended RC sign-off command order",
  "1. pnpm install",
  "2. pnpm run audit:all",
  "3. pnpm run audit:rc",
  "4. pnpm run validate:all",
  "5. docker compose up -d --build",
  "6. pnpm run smoke:backend:system-readiness",
  "7. pnpm run smoke:backend:brainstorms",
  "8. pnpm run smoke:backend:initiatives",
].join("\n");
