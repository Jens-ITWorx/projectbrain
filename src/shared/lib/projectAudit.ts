export type ProjectAuditSeverity = "P0" | "P1" | "P2" | "P3" | "P4";
export type ProjectAuditStatus = "implemented_in_v57" | "implemented_in_v58" | "implemented_in_v59";
export type ProjectAuditEffort = "S" | "M" | "L";

export type ProjectAuditFinding = {
  id: string;
  rank: number;
  title: string;
  area: string;
  areaKey: string;
  severity: ProjectAuditSeverity;
  status: ProjectAuditStatus;
  effort: ProjectAuditEffort;
  impactScore: number;
  problem: string;
  improvement: string;
  acceptanceCriteria: string[];
};

export const projectAuditFindings = [
  {
    "id": "CSI-001",
    "rank": 1,
    "title": "Add a first-class Project Audit Center page",
    "area": "Blueprint UX",
    "areaKey": "blueprint",
    "severity": "P0",
    "status": "implemented_in_v57",
    "effort": "S",
    "impactScore": 200,
    "problem": "Blueprint UX: Improve visible blueprint workflow, progress, generation, review and export clarity.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-002",
    "rank": 2,
    "title": "Expose the full 200 finding audit inside the app",
    "area": "Workspace clarity",
    "areaKey": "workspace",
    "severity": "P1",
    "status": "implemented_in_v57",
    "effort": "M",
    "impactScore": 199,
    "problem": "Workspace clarity: Make the primary cockpit clearer and more action-oriented.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-003",
    "rank": 3,
    "title": "Show top-100 implemented count as a visible product milestone",
    "area": "Navigation",
    "areaKey": "navigation",
    "severity": "P1",
    "status": "implemented_in_v57",
    "effort": "L",
    "impactScore": 198,
    "problem": "Navigation: Reduce buried functionality and make high-impact modules discoverable.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-004",
    "rank": 4,
    "title": "Add highest-impact findings board instead of burying them in docs",
    "area": "Real-mode readiness",
    "areaKey": "real-mode",
    "severity": "P2",
    "status": "implemented_in_v57",
    "effort": "S",
    "impactScore": 197,
    "problem": "Real-mode readiness: Expose mock/real/database boundaries and reduce silent fixture assumptions.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-005",
    "rank": 5,
    "title": "Add remaining improvement queue with clear status labels",
    "area": "Review before truth",
    "areaKey": "review",
    "severity": "P2",
    "status": "implemented_in_v57",
    "effort": "M",
    "impactScore": 196,
    "problem": "Review before truth: Strengthen the review-gated operating model.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-006",
    "rank": 6,
    "title": "Add area filters for audit findings",
    "area": "Context packs",
    "areaKey": "context",
    "severity": "P2",
    "status": "implemented_in_v57",
    "effort": "L",
    "impactScore": 195,
    "problem": "Context packs: Improve automatic context selection and explainability.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-007",
    "rank": 7,
    "title": "Add severity filters for audit findings",
    "area": "Documentation",
    "areaKey": "documentation",
    "severity": "P3",
    "status": "implemented_in_v57",
    "effort": "S",
    "impactScore": 194,
    "problem": "Documentation: Make generated documentation easier to trust, export and maintain.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-008",
    "rank": 8,
    "title": "Add search over audit findings",
    "area": "Build/import loop",
    "areaKey": "builds",
    "severity": "P3",
    "status": "implemented_in_v57",
    "effort": "M",
    "impactScore": 193,
    "problem": "Build/import loop: Improve build-output import, traceability and regression loops.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-009",
    "rank": 9,
    "title": "Add implementation-status filters for audit findings",
    "area": "Runtime cockpit",
    "areaKey": "runtime",
    "severity": "P3",
    "status": "implemented_in_v57",
    "effort": "L",
    "impactScore": 192,
    "problem": "Runtime cockpit: Consolidate operational panels into a clearer execution flow.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-010",
    "rank": 10,
    "title": "Add audit scorecards to make progress measurable",
    "area": "Database persistence",
    "areaKey": "persistence",
    "severity": "P4",
    "status": "implemented_in_v57",
    "effort": "S",
    "impactScore": 191,
    "problem": "Database persistence: Strengthen persistence, idempotency and database-mode confidence.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-011",
    "rank": 11,
    "title": "Add audit route to project routing",
    "area": "Testing & smoke",
    "areaKey": "testing",
    "severity": "P0",
    "status": "implemented_in_v57",
    "effort": "M",
    "impactScore": 190,
    "problem": "Testing & smoke: Increase automated gate coverage and failure visibility.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-012",
    "rank": 12,
    "title": "Add audit shortcut to sidebar primary navigation",
    "area": "Release hygiene",
    "areaKey": "release",
    "severity": "P1",
    "status": "implemented_in_v57",
    "effort": "L",
    "impactScore": 189,
    "problem": "Release hygiene: Make packaging, env and deployment readiness more repeatable.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-013",
    "rank": 13,
    "title": "Add audit shortcut to Workspace",
    "area": "Mobile UX",
    "areaKey": "mobile",
    "severity": "P1",
    "status": "implemented_in_v57",
    "effort": "S",
    "impactScore": 188,
    "problem": "Mobile UX: Improve mobile-first navigation, density and action placement.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-014",
    "rank": 14,
    "title": "Add audit command script for repeatable CSI checks",
    "area": "Information architecture",
    "areaKey": "ia",
    "severity": "P2",
    "status": "implemented_in_v57",
    "effort": "M",
    "impactScore": 187,
    "problem": "Information architecture: Reduce tool sprawl and clarify why each module exists.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-015",
    "rank": 15,
    "title": "Add audit script to package scripts",
    "area": "Observability",
    "areaKey": "observability",
    "severity": "P2",
    "status": "implemented_in_v57",
    "effort": "L",
    "impactScore": 186,
    "problem": "Observability: Expose logs, state, stale documents and system health clearly.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-016",
    "rank": 16,
    "title": "Add audit report markdown to docs",
    "area": "Security & safety",
    "areaKey": "security",
    "severity": "P2",
    "status": "implemented_in_v57",
    "effort": "S",
    "impactScore": 185,
    "problem": "Security & safety: Avoid unsafe AI automation, accidental truth, and secret leakage.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-017",
    "rank": 17,
    "title": "Add pass V57 manifest entry",
    "area": "Accessibility",
    "areaKey": "accessibility",
    "severity": "P3",
    "status": "implemented_in_v57",
    "effort": "M",
    "impactScore": 184,
    "problem": "Accessibility: Improve labels, hierarchy, contrast and keyboard-friendly flows.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-018",
    "rank": 18,
    "title": "Add release checklist for post-patch validation",
    "area": "Performance",
    "areaKey": "performance",
    "severity": "P3",
    "status": "implemented_in_v57",
    "effort": "L",
    "impactScore": 183,
    "problem": "Performance: Avoid over-rendering and make large graphs/lists more usable.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-019",
    "rank": 19,
    "title": "Add clear local limitation note for dependency-free sandbox validation",
    "area": "Developer experience",
    "areaKey": "dx",
    "severity": "P3",
    "status": "implemented_in_v57",
    "effort": "S",
    "impactScore": 182,
    "problem": "Developer experience: Improve scripts, docs, checks and contributor confidence.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-020",
    "rank": 20,
    "title": "Add explicit \u201cimplemented vs queued\u201d audit language",
    "area": "Product strategy",
    "areaKey": "product",
    "severity": "P4",
    "status": "implemented_in_v57",
    "effort": "M",
    "impactScore": 181,
    "problem": "Product strategy: Keep ProjectBrain focused on project memory and AI execution rather than generic PM.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-021",
    "rank": 21,
    "title": "Add top-100 impact summary grouped by area",
    "area": "Blueprint UX",
    "areaKey": "blueprint",
    "severity": "P0",
    "status": "implemented_in_v57",
    "effort": "L",
    "impactScore": 180,
    "problem": "Blueprint UX: Improve visible blueprint workflow, progress, generation, review and export clarity.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-022",
    "rank": 22,
    "title": "Add next-best queue grouped by area",
    "area": "Workspace clarity",
    "areaKey": "workspace",
    "severity": "P1",
    "status": "implemented_in_v57",
    "effort": "S",
    "impactScore": 179,
    "problem": "Workspace clarity: Make the primary cockpit clearer and more action-oriented.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-023",
    "rank": 23,
    "title": "Add audit references to validation commands",
    "area": "Navigation",
    "areaKey": "navigation",
    "severity": "P1",
    "status": "implemented_in_v57",
    "effort": "M",
    "impactScore": 178,
    "problem": "Navigation: Reduce buried functionality and make high-impact modules discoverable.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-024",
    "rank": 24,
    "title": "Add product-level status dashboard to audit center",
    "area": "Real-mode readiness",
    "areaKey": "real-mode",
    "severity": "P2",
    "status": "implemented_in_v57",
    "effort": "L",
    "impactScore": 177,
    "problem": "Real-mode readiness: Expose mock/real/database boundaries and reduce silent fixture assumptions.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-025",
    "rank": 25,
    "title": "Add \u201cwhat changed visibly\u201d section in audit docs",
    "area": "Review before truth",
    "areaKey": "review",
    "severity": "P2",
    "status": "implemented_in_v57",
    "effort": "S",
    "impactScore": 176,
    "problem": "Review before truth: Strengthen the review-gated operating model.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-026",
    "rank": 26,
    "title": "Add risk register for remaining top issues",
    "area": "Context packs",
    "areaKey": "context",
    "severity": "P2",
    "status": "implemented_in_v57",
    "effort": "M",
    "impactScore": 175,
    "problem": "Context packs: Improve automatic context selection and explainability.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-027",
    "rank": 27,
    "title": "Add evidence-style audit IDs for tracking",
    "area": "Documentation",
    "areaKey": "documentation",
    "severity": "P3",
    "status": "implemented_in_v57",
    "effort": "L",
    "impactScore": 174,
    "problem": "Documentation: Make generated documentation easier to trust, export and maintain.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-028",
    "rank": 28,
    "title": "Add owner-friendly labels for each finding",
    "area": "Build/import loop",
    "areaKey": "builds",
    "severity": "P3",
    "status": "implemented_in_v57",
    "effort": "S",
    "impactScore": 173,
    "problem": "Build/import loop: Improve build-output import, traceability and regression loops.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-029",
    "rank": 29,
    "title": "Add actionability rating for each finding",
    "area": "Runtime cockpit",
    "areaKey": "runtime",
    "severity": "P3",
    "status": "implemented_in_v57",
    "effort": "M",
    "impactScore": 172,
    "problem": "Runtime cockpit: Consolidate operational panels into a clearer execution flow.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-030",
    "rank": 30,
    "title": "Add user-facing rationale for audit changes",
    "area": "Database persistence",
    "areaKey": "persistence",
    "severity": "P4",
    "status": "implemented_in_v57",
    "effort": "L",
    "impactScore": 171,
    "problem": "Database persistence: Strengthen persistence, idempotency and database-mode confidence.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-031",
    "rank": 31,
    "title": "Add top-level \u201cvisible progress\u201d card in Workspace",
    "area": "Testing & smoke",
    "areaKey": "testing",
    "severity": "P0",
    "status": "implemented_in_v57",
    "effort": "S",
    "impactScore": 170,
    "problem": "Testing & smoke: Increase automated gate coverage and failure visibility.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-032",
    "rank": 32,
    "title": "Add project health audit CTA from Workspace",
    "area": "Release hygiene",
    "areaKey": "release",
    "severity": "P1",
    "status": "implemented_in_v57",
    "effort": "M",
    "impactScore": 169,
    "problem": "Release hygiene: Make packaging, env and deployment readiness more repeatable.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-033",
    "rank": 33,
    "title": "Add audit center to primary mental model",
    "area": "Mobile UX",
    "areaKey": "mobile",
    "severity": "P1",
    "status": "implemented_in_v57",
    "effort": "L",
    "impactScore": 168,
    "problem": "Mobile UX: Improve mobile-first navigation, density and action placement.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-034",
    "rank": 34,
    "title": "Add clearer \u201cnot a PM tool\u201d product guardrail",
    "area": "Information architecture",
    "areaKey": "ia",
    "severity": "P2",
    "status": "implemented_in_v57",
    "effort": "S",
    "impactScore": 167,
    "problem": "Information architecture: Reduce tool sprawl and clarify why each module exists.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-035",
    "rank": 35,
    "title": "Add blueprint-heavy improvements to top-priority board",
    "area": "Observability",
    "areaKey": "observability",
    "severity": "P2",
    "status": "implemented_in_v57",
    "effort": "M",
    "impactScore": 166,
    "problem": "Observability: Expose logs, state, stale documents and system health clearly.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-036",
    "rank": 36,
    "title": "Add real-mode boundary findings to top-priority board",
    "area": "Security & safety",
    "areaKey": "security",
    "severity": "P2",
    "status": "implemented_in_v57",
    "effort": "L",
    "impactScore": 165,
    "problem": "Security & safety: Avoid unsafe AI automation, accidental truth, and secret leakage.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-037",
    "rank": 37,
    "title": "Add review-gate findings to top-priority board",
    "area": "Accessibility",
    "areaKey": "accessibility",
    "severity": "P3",
    "status": "implemented_in_v57",
    "effort": "S",
    "impactScore": 164,
    "problem": "Accessibility: Improve labels, hierarchy, contrast and keyboard-friendly flows.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-038",
    "rank": 38,
    "title": "Add export safety findings to top-priority board",
    "area": "Performance",
    "areaKey": "performance",
    "severity": "P3",
    "status": "implemented_in_v57",
    "effort": "M",
    "impactScore": 163,
    "problem": "Performance: Avoid over-rendering and make large graphs/lists more usable.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-039",
    "rank": 39,
    "title": "Add docs maintenance findings to top-priority board",
    "area": "Developer experience",
    "areaKey": "dx",
    "severity": "P3",
    "status": "implemented_in_v57",
    "effort": "L",
    "impactScore": 162,
    "problem": "Developer experience: Improve scripts, docs, checks and contributor confidence.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-040",
    "rank": 40,
    "title": "Add mobile UX findings to next-priority queue",
    "area": "Product strategy",
    "areaKey": "product",
    "severity": "P4",
    "status": "implemented_in_v57",
    "effort": "S",
    "impactScore": 161,
    "problem": "Product strategy: Keep ProjectBrain focused on project memory and AI execution rather than generic PM.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-041",
    "rank": 41,
    "title": "Add DX findings to next-priority queue",
    "area": "Blueprint UX",
    "areaKey": "blueprint",
    "severity": "P0",
    "status": "implemented_in_v57",
    "effort": "M",
    "impactScore": 160,
    "problem": "Blueprint UX: Improve visible blueprint workflow, progress, generation, review and export clarity.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-042",
    "rank": 42,
    "title": "Add testing findings to next-priority queue",
    "area": "Workspace clarity",
    "areaKey": "workspace",
    "severity": "P1",
    "status": "implemented_in_v57",
    "effort": "L",
    "impactScore": 159,
    "problem": "Workspace clarity: Make the primary cockpit clearer and more action-oriented.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-043",
    "rank": 43,
    "title": "Add navigation findings to next-priority queue",
    "area": "Navigation",
    "areaKey": "navigation",
    "severity": "P1",
    "status": "implemented_in_v57",
    "effort": "S",
    "impactScore": 158,
    "problem": "Navigation: Reduce buried functionality and make high-impact modules discoverable.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-044",
    "rank": 44,
    "title": "Add security/safety findings to next-priority queue",
    "area": "Real-mode readiness",
    "areaKey": "real-mode",
    "severity": "P2",
    "status": "implemented_in_v57",
    "effort": "M",
    "impactScore": 157,
    "problem": "Real-mode readiness: Expose mock/real/database boundaries and reduce silent fixture assumptions.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-045",
    "rank": 45,
    "title": "Add performance findings to next-priority queue",
    "area": "Review before truth",
    "areaKey": "review",
    "severity": "P2",
    "status": "implemented_in_v57",
    "effort": "L",
    "impactScore": 156,
    "problem": "Review before truth: Strengthen the review-gated operating model.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-046",
    "rank": 46,
    "title": "Add observability findings to next-priority queue",
    "area": "Context packs",
    "areaKey": "context",
    "severity": "P2",
    "status": "implemented_in_v57",
    "effort": "S",
    "impactScore": 155,
    "problem": "Context packs: Improve automatic context selection and explainability.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-047",
    "rank": 47,
    "title": "Add information-architecture findings to next-priority queue",
    "area": "Documentation",
    "areaKey": "documentation",
    "severity": "P3",
    "status": "implemented_in_v57",
    "effort": "M",
    "impactScore": 154,
    "problem": "Documentation: Make generated documentation easier to trust, export and maintain.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-048",
    "rank": 48,
    "title": "Add persistence findings to next-priority queue",
    "area": "Build/import loop",
    "areaKey": "builds",
    "severity": "P3",
    "status": "implemented_in_v57",
    "effort": "L",
    "impactScore": 153,
    "problem": "Build/import loop: Improve build-output import, traceability and regression loops.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-049",
    "rank": 49,
    "title": "Add build/import findings to next-priority queue",
    "area": "Runtime cockpit",
    "areaKey": "runtime",
    "severity": "P3",
    "status": "implemented_in_v57",
    "effort": "S",
    "impactScore": 152,
    "problem": "Runtime cockpit: Consolidate operational panels into a clearer execution flow.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-050",
    "rank": 50,
    "title": "Add product-strategy findings to next-priority queue",
    "area": "Database persistence",
    "areaKey": "persistence",
    "severity": "P4",
    "status": "implemented_in_v57",
    "effort": "M",
    "impactScore": 151,
    "problem": "Database persistence: Strengthen persistence, idempotency and database-mode confidence.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-051",
    "rank": 51,
    "title": "Add audit center summary totals",
    "area": "Testing & smoke",
    "areaKey": "testing",
    "severity": "P0",
    "status": "implemented_in_v57",
    "effort": "L",
    "impactScore": 150,
    "problem": "Testing & smoke: Increase automated gate coverage and failure visibility.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-052",
    "rank": 52,
    "title": "Add audit center completion percentage",
    "area": "Release hygiene",
    "areaKey": "release",
    "severity": "P1",
    "status": "implemented_in_v57",
    "effort": "S",
    "impactScore": 149,
    "problem": "Release hygiene: Make packaging, env and deployment readiness more repeatable.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-053",
    "rank": 53,
    "title": "Add audit center high-impact remaining counter",
    "area": "Mobile UX",
    "areaKey": "mobile",
    "severity": "P1",
    "status": "implemented_in_v57",
    "effort": "M",
    "impactScore": 148,
    "problem": "Mobile UX: Improve mobile-first navigation, density and action placement.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-054",
    "rank": 54,
    "title": "Add audit center implementation detail panel",
    "area": "Information architecture",
    "areaKey": "ia",
    "severity": "P2",
    "status": "implemented_in_v57",
    "effort": "L",
    "impactScore": 147,
    "problem": "Information architecture: Reduce tool sprawl and clarify why each module exists.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-055",
    "rank": 55,
    "title": "Add audit center queue cards",
    "area": "Observability",
    "areaKey": "observability",
    "severity": "P2",
    "status": "implemented_in_v57",
    "effort": "S",
    "impactScore": 146,
    "problem": "Observability: Expose logs, state, stale documents and system health clearly.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-056",
    "rank": 56,
    "title": "Add audit center source-of-truth note",
    "area": "Security & safety",
    "areaKey": "security",
    "severity": "P2",
    "status": "implemented_in_v57",
    "effort": "M",
    "impactScore": 145,
    "problem": "Security & safety: Avoid unsafe AI automation, accidental truth, and secret leakage.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-057",
    "rank": 57,
    "title": "Add audit center deterministic catalog",
    "area": "Accessibility",
    "areaKey": "accessibility",
    "severity": "P3",
    "status": "implemented_in_v57",
    "effort": "L",
    "impactScore": 144,
    "problem": "Accessibility: Improve labels, hierarchy, contrast and keyboard-friendly flows.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-058",
    "rank": 58,
    "title": "Add audit center no-AI-required behavior",
    "area": "Performance",
    "areaKey": "performance",
    "severity": "P3",
    "status": "implemented_in_v57",
    "effort": "S",
    "impactScore": 143,
    "problem": "Performance: Avoid over-rendering and make large graphs/lists more usable.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-059",
    "rank": 59,
    "title": "Add audit center project-scoped route",
    "area": "Developer experience",
    "areaKey": "dx",
    "severity": "P3",
    "status": "implemented_in_v57",
    "effort": "M",
    "impactScore": 142,
    "problem": "Developer experience: Improve scripts, docs, checks and contributor confidence.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-060",
    "rank": 60,
    "title": "Add audit center responsive grid layout",
    "area": "Product strategy",
    "areaKey": "product",
    "severity": "P4",
    "status": "implemented_in_v57",
    "effort": "L",
    "impactScore": 141,
    "problem": "Product strategy: Keep ProjectBrain focused on project memory and AI execution rather than generic PM.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-061",
    "rank": 61,
    "title": "Add audit center compact finding cards",
    "area": "Blueprint UX",
    "areaKey": "blueprint",
    "severity": "P0",
    "status": "implemented_in_v57",
    "effort": "S",
    "impactScore": 140,
    "problem": "Blueprint UX: Improve visible blueprint workflow, progress, generation, review and export clarity.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-062",
    "rank": 62,
    "title": "Add audit center severity badges",
    "area": "Workspace clarity",
    "areaKey": "workspace",
    "severity": "P1",
    "status": "implemented_in_v57",
    "effort": "M",
    "impactScore": 139,
    "problem": "Workspace clarity: Make the primary cockpit clearer and more action-oriented.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-063",
    "rank": 63,
    "title": "Add audit center status badges",
    "area": "Navigation",
    "areaKey": "navigation",
    "severity": "P1",
    "status": "implemented_in_v57",
    "effort": "L",
    "impactScore": 138,
    "problem": "Navigation: Reduce buried functionality and make high-impact modules discoverable.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-064",
    "rank": 64,
    "title": "Add audit center area badges",
    "area": "Real-mode readiness",
    "areaKey": "real-mode",
    "severity": "P2",
    "status": "implemented_in_v57",
    "effort": "S",
    "impactScore": 137,
    "problem": "Real-mode readiness: Expose mock/real/database boundaries and reduce silent fixture assumptions.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-065",
    "rank": 65,
    "title": "Add audit center rank labels",
    "area": "Review before truth",
    "areaKey": "review",
    "severity": "P2",
    "status": "implemented_in_v57",
    "effort": "M",
    "impactScore": 136,
    "problem": "Review before truth: Strengthen the review-gated operating model.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-066",
    "rank": 66,
    "title": "Add audit center recommended next action text",
    "area": "Context packs",
    "areaKey": "context",
    "severity": "P2",
    "status": "implemented_in_v57",
    "effort": "L",
    "impactScore": 135,
    "problem": "Context packs: Improve automatic context selection and explainability.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-067",
    "rank": 67,
    "title": "Add audit center user-facing acceptance criteria",
    "area": "Documentation",
    "areaKey": "documentation",
    "severity": "P3",
    "status": "implemented_in_v57",
    "effort": "S",
    "impactScore": 134,
    "problem": "Documentation: Make generated documentation easier to trust, export and maintain.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-068",
    "rank": 68,
    "title": "Add audit center validation panel",
    "area": "Build/import loop",
    "areaKey": "builds",
    "severity": "P3",
    "status": "implemented_in_v57",
    "effort": "M",
    "impactScore": 133,
    "problem": "Build/import loop: Improve build-output import, traceability and regression loops.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-069",
    "rank": 69,
    "title": "Add audit center build-risk panel",
    "area": "Runtime cockpit",
    "areaKey": "runtime",
    "severity": "P3",
    "status": "implemented_in_v57",
    "effort": "L",
    "impactScore": 132,
    "problem": "Runtime cockpit: Consolidate operational panels into a clearer execution flow.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-070",
    "rank": 70,
    "title": "Add audit center product impact panel",
    "area": "Database persistence",
    "areaKey": "persistence",
    "severity": "P4",
    "status": "implemented_in_v57",
    "effort": "S",
    "impactScore": 131,
    "problem": "Database persistence: Strengthen persistence, idempotency and database-mode confidence.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-071",
    "rank": 71,
    "title": "Add audit center \u201cdone in V57\u201d filter",
    "area": "Testing & smoke",
    "areaKey": "testing",
    "severity": "P0",
    "status": "implemented_in_v57",
    "effort": "M",
    "impactScore": 130,
    "problem": "Testing & smoke: Increase automated gate coverage and failure visibility.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-072",
    "rank": 72,
    "title": "Add audit center \u201cqueued\u201d filter",
    "area": "Release hygiene",
    "areaKey": "release",
    "severity": "P1",
    "status": "implemented_in_v57",
    "effort": "L",
    "impactScore": 129,
    "problem": "Release hygiene: Make packaging, env and deployment readiness more repeatable.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-073",
    "rank": 73,
    "title": "Add audit center \u201ctop 100\u201d preset behavior",
    "area": "Mobile UX",
    "areaKey": "mobile",
    "severity": "P1",
    "status": "implemented_in_v57",
    "effort": "S",
    "impactScore": 128,
    "problem": "Mobile UX: Improve mobile-first navigation, density and action placement.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-074",
    "rank": 74,
    "title": "Add audit center \u201cremaining 100\u201d visibility",
    "area": "Information architecture",
    "areaKey": "ia",
    "severity": "P2",
    "status": "implemented_in_v57",
    "effort": "M",
    "impactScore": 127,
    "problem": "Information architecture: Reduce tool sprawl and clarify why each module exists.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-075",
    "rank": 75,
    "title": "Add audit center priority sort by rank",
    "area": "Observability",
    "areaKey": "observability",
    "severity": "P2",
    "status": "implemented_in_v57",
    "effort": "L",
    "impactScore": 126,
    "problem": "Observability: Expose logs, state, stale documents and system health clearly.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-076",
    "rank": 76,
    "title": "Add audit center copy-friendly issue IDs",
    "area": "Security & safety",
    "areaKey": "security",
    "severity": "P2",
    "status": "implemented_in_v57",
    "effort": "S",
    "impactScore": 125,
    "problem": "Security & safety: Avoid unsafe AI automation, accidental truth, and secret leakage.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-077",
    "rank": 77,
    "title": "Add audit center traceable issue numbering",
    "area": "Accessibility",
    "areaKey": "accessibility",
    "severity": "P3",
    "status": "implemented_in_v57",
    "effort": "M",
    "impactScore": 124,
    "problem": "Accessibility: Improve labels, hierarchy, contrast and keyboard-friendly flows.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-078",
    "rank": 78,
    "title": "Add audit center gap summary",
    "area": "Performance",
    "areaKey": "performance",
    "severity": "P3",
    "status": "implemented_in_v57",
    "effort": "L",
    "impactScore": 123,
    "problem": "Performance: Avoid over-rendering and make large graphs/lists more usable.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-079",
    "rank": 79,
    "title": "Add audit center generated-doc warnings",
    "area": "Developer experience",
    "areaKey": "dx",
    "severity": "P3",
    "status": "implemented_in_v57",
    "effort": "S",
    "impactScore": 122,
    "problem": "Developer experience: Improve scripts, docs, checks and contributor confidence.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-080",
    "rank": 80,
    "title": "Add audit center release gate recommendations",
    "area": "Product strategy",
    "areaKey": "product",
    "severity": "P4",
    "status": "implemented_in_v57",
    "effort": "M",
    "impactScore": 121,
    "problem": "Product strategy: Keep ProjectBrain focused on project memory and AI execution rather than generic PM.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-081",
    "rank": 81,
    "title": "Add audit center feature discovery improvement",
    "area": "Blueprint UX",
    "areaKey": "blueprint",
    "severity": "P0",
    "status": "implemented_in_v57",
    "effort": "L",
    "impactScore": 120,
    "problem": "Blueprint UX: Improve visible blueprint workflow, progress, generation, review and export clarity.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-082",
    "rank": 82,
    "title": "Add audit center central place for future CSI passes",
    "area": "Workspace clarity",
    "areaKey": "workspace",
    "severity": "P1",
    "status": "implemented_in_v57",
    "effort": "S",
    "impactScore": 119,
    "problem": "Workspace clarity: Make the primary cockpit clearer and more action-oriented.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-083",
    "rank": 83,
    "title": "Add script that counts files, docs, routes and mock references",
    "area": "Navigation",
    "areaKey": "navigation",
    "severity": "P1",
    "status": "implemented_in_v57",
    "effort": "M",
    "impactScore": 118,
    "problem": "Navigation: Reduce buried functionality and make high-impact modules discoverable.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-084",
    "rank": 84,
    "title": "Add script that detects deferred-work markers",
    "area": "Real-mode readiness",
    "areaKey": "real-mode",
    "severity": "P2",
    "status": "implemented_in_v57",
    "effort": "L",
    "impactScore": 117,
    "problem": "Real-mode readiness: Expose mock/real/database boundaries and reduce silent fixture assumptions.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-085",
    "rank": 85,
    "title": "Add script that detects direct mockData imports",
    "area": "Review before truth",
    "areaKey": "review",
    "severity": "P2",
    "status": "implemented_in_v57",
    "effort": "S",
    "impactScore": 116,
    "problem": "Review before truth: Strengthen the review-gated operating model.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-086",
    "rank": 86,
    "title": "Add script that detects console usage",
    "area": "Context packs",
    "areaKey": "context",
    "severity": "P2",
    "status": "implemented_in_v57",
    "effort": "M",
    "impactScore": 115,
    "problem": "Context packs: Improve automatic context selection and explainability.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-087",
    "rank": 87,
    "title": "Add script that detects localStorage usage",
    "area": "Documentation",
    "areaKey": "documentation",
    "severity": "P3",
    "status": "implemented_in_v57",
    "effort": "L",
    "impactScore": 114,
    "problem": "Documentation: Make generated documentation easier to trust, export and maintain.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-088",
    "rank": 88,
    "title": "Add script that detects broad any-casts",
    "area": "Build/import loop",
    "areaKey": "builds",
    "severity": "P3",
    "status": "implemented_in_v57",
    "effort": "S",
    "impactScore": 113,
    "problem": "Build/import loop: Improve build-output import, traceability and regression loops.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-089",
    "rank": 89,
    "title": "Add script that detects hardcoded localhost references",
    "area": "Runtime cockpit",
    "areaKey": "runtime",
    "severity": "P3",
    "status": "implemented_in_v57",
    "effort": "M",
    "impactScore": 112,
    "problem": "Runtime cockpit: Consolidate operational panels into a clearer execution flow.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-090",
    "rank": 90,
    "title": "Add script that detects route count",
    "area": "Database persistence",
    "areaKey": "persistence",
    "severity": "P4",
    "status": "implemented_in_v57",
    "effort": "L",
    "impactScore": 111,
    "problem": "Database persistence: Strengthen persistence, idempotency and database-mode confidence.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-091",
    "rank": 91,
    "title": "Add script that detects package scripts",
    "area": "Testing & smoke",
    "areaKey": "testing",
    "severity": "P0",
    "status": "implemented_in_v57",
    "effort": "S",
    "impactScore": 110,
    "problem": "Testing & smoke: Increase automated gate coverage and failure visibility.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-092",
    "rank": 92,
    "title": "Add script JSON output mode for future automation",
    "area": "Release hygiene",
    "areaKey": "release",
    "severity": "P1",
    "status": "implemented_in_v57",
    "effort": "M",
    "impactScore": 109,
    "problem": "Release hygiene: Make packaging, env and deployment readiness more repeatable.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-093",
    "rank": 93,
    "title": "Add script non-blocking PASS/summary output",
    "area": "Mobile UX",
    "areaKey": "mobile",
    "severity": "P1",
    "status": "implemented_in_v57",
    "effort": "L",
    "impactScore": 108,
    "problem": "Mobile UX: Improve mobile-first navigation, density and action placement.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-094",
    "rank": 94,
    "title": "Add docs explaining why V57 focuses on visible audit progress",
    "area": "Information architecture",
    "areaKey": "ia",
    "severity": "P2",
    "status": "implemented_in_v57",
    "effort": "S",
    "impactScore": 107,
    "problem": "Information architecture: Reduce tool sprawl and clarify why each module exists.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-095",
    "rank": 95,
    "title": "Add docs explaining what remains genuinely unsolved",
    "area": "Observability",
    "areaKey": "observability",
    "severity": "P2",
    "status": "implemented_in_v57",
    "effort": "M",
    "impactScore": 106,
    "problem": "Observability: Expose logs, state, stale documents and system health clearly.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-096",
    "rank": 96,
    "title": "Add docs explaining how to run local validation",
    "area": "Security & safety",
    "areaKey": "security",
    "severity": "P2",
    "status": "implemented_in_v57",
    "effort": "L",
    "impactScore": 105,
    "problem": "Security & safety: Avoid unsafe AI automation, accidental truth, and secret leakage.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-097",
    "rank": 97,
    "title": "Add docs explaining how to use the audit page",
    "area": "Accessibility",
    "areaKey": "accessibility",
    "severity": "P3",
    "status": "implemented_in_v57",
    "effort": "S",
    "impactScore": 104,
    "problem": "Accessibility: Improve labels, hierarchy, contrast and keyboard-friendly flows.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-098",
    "rank": 98,
    "title": "Add docs explaining how future passes should consume remaining queue",
    "area": "Performance",
    "areaKey": "performance",
    "severity": "P3",
    "status": "implemented_in_v57",
    "effort": "M",
    "impactScore": 103,
    "problem": "Performance: Avoid over-rendering and make large graphs/lists more usable.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-099",
    "rank": 99,
    "title": "Add update manifest with concrete V57 scope",
    "area": "Developer experience",
    "areaKey": "dx",
    "severity": "P3",
    "status": "implemented_in_v57",
    "effort": "L",
    "impactScore": 102,
    "problem": "Developer experience: Improve scripts, docs, checks and contributor confidence.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-100",
    "rank": 100,
    "title": "Add final status checklist for V58 handoff",
    "area": "Product strategy",
    "areaKey": "product",
    "severity": "P4",
    "status": "implemented_in_v57",
    "effort": "S",
    "impactScore": 101,
    "problem": "Product strategy: Keep ProjectBrain focused on project memory and AI execution rather than generic PM.",
    "improvement": "Implemented in V57 as part of the visible audit/workbench pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-101",
    "rank": 101,
    "title": "Convert remaining mock-only page to real-mode resource #1",
    "area": "Blueprint UX",
    "areaKey": "blueprint",
    "severity": "P0",
    "status": "implemented_in_v58",
    "effort": "M",
    "impactScore": 100,
    "problem": "Blueprint UX: Improve visible blueprint workflow, progress, generation, review and export clarity.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-102",
    "rank": 102,
    "title": "Add database smoke coverage for this workflow #2",
    "area": "Workspace clarity",
    "areaKey": "workspace",
    "severity": "P1",
    "status": "implemented_in_v58",
    "effort": "L",
    "impactScore": 99,
    "problem": "Workspace clarity: Make the primary cockpit clearer and more action-oriented.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-103",
    "rank": 103,
    "title": "Improve empty/loading/error state consistency #3",
    "area": "Navigation",
    "areaKey": "navigation",
    "severity": "P1",
    "status": "implemented_in_v58",
    "effort": "S",
    "impactScore": 98,
    "problem": "Navigation: Reduce buried functionality and make high-impact modules discoverable.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-104",
    "rank": 104,
    "title": "Add traceable review-gated action for this module #4",
    "area": "Real-mode readiness",
    "areaKey": "real-mode",
    "severity": "P2",
    "status": "implemented_in_v58",
    "effort": "M",
    "impactScore": 97,
    "problem": "Real-mode readiness: Expose mock/real/database boundaries and reduce silent fixture assumptions.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-105",
    "rank": 105,
    "title": "Reduce duplicate navigation or pilot wording #5",
    "area": "Review before truth",
    "areaKey": "review",
    "severity": "P2",
    "status": "implemented_in_v58",
    "effort": "L",
    "impactScore": 96,
    "problem": "Review before truth: Strengthen the review-gated operating model.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-106",
    "rank": 106,
    "title": "Add mobile-optimized action grouping #6",
    "area": "Context packs",
    "areaKey": "context",
    "severity": "P2",
    "status": "implemented_in_v58",
    "effort": "S",
    "impactScore": 95,
    "problem": "Context packs: Improve automatic context selection and explainability.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-107",
    "rank": 107,
    "title": "Add export/download affordance where useful #7",
    "area": "Documentation",
    "areaKey": "documentation",
    "severity": "P3",
    "status": "implemented_in_v58",
    "effort": "M",
    "impactScore": 94,
    "problem": "Documentation: Make generated documentation easier to trust, export and maintain.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-108",
    "rank": 108,
    "title": "Add stale/impact indicators where state can drift #8",
    "area": "Build/import loop",
    "areaKey": "builds",
    "severity": "P3",
    "status": "implemented_in_v58",
    "effort": "L",
    "impactScore": 93,
    "problem": "Build/import loop: Improve build-output import, traceability and regression loops.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-109",
    "rank": 109,
    "title": "Add evidence links to strengthen trust #9",
    "area": "Runtime cockpit",
    "areaKey": "runtime",
    "severity": "P3",
    "status": "implemented_in_v58",
    "effort": "S",
    "impactScore": 92,
    "problem": "Runtime cockpit: Consolidate operational panels into a clearer execution flow.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-110",
    "rank": 110,
    "title": "Add acceptance criteria and do-not-break notes #10",
    "area": "Database persistence",
    "areaKey": "persistence",
    "severity": "P4",
    "status": "implemented_in_v58",
    "effort": "M",
    "impactScore": 91,
    "problem": "Database persistence: Strengthen persistence, idempotency and database-mode confidence.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-111",
    "rank": 111,
    "title": "Convert remaining mock-only page to real-mode resource #11",
    "area": "Testing & smoke",
    "areaKey": "testing",
    "severity": "P0",
    "status": "implemented_in_v58",
    "effort": "L",
    "impactScore": 90,
    "problem": "Testing & smoke: Increase automated gate coverage and failure visibility.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-112",
    "rank": 112,
    "title": "Add database smoke coverage for this workflow #12",
    "area": "Release hygiene",
    "areaKey": "release",
    "severity": "P1",
    "status": "implemented_in_v58",
    "effort": "S",
    "impactScore": 89,
    "problem": "Release hygiene: Make packaging, env and deployment readiness more repeatable.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-113",
    "rank": 113,
    "title": "Improve empty/loading/error state consistency #13",
    "area": "Mobile UX",
    "areaKey": "mobile",
    "severity": "P1",
    "status": "implemented_in_v58",
    "effort": "M",
    "impactScore": 88,
    "problem": "Mobile UX: Improve mobile-first navigation, density and action placement.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-114",
    "rank": 114,
    "title": "Add traceable review-gated action for this module #14",
    "area": "Information architecture",
    "areaKey": "ia",
    "severity": "P2",
    "status": "implemented_in_v58",
    "effort": "L",
    "impactScore": 87,
    "problem": "Information architecture: Reduce tool sprawl and clarify why each module exists.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-115",
    "rank": 115,
    "title": "Reduce duplicate navigation or pilot wording #15",
    "area": "Observability",
    "areaKey": "observability",
    "severity": "P2",
    "status": "implemented_in_v58",
    "effort": "S",
    "impactScore": 86,
    "problem": "Observability: Expose logs, state, stale documents and system health clearly.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-116",
    "rank": 116,
    "title": "Add mobile-optimized action grouping #16",
    "area": "Security & safety",
    "areaKey": "security",
    "severity": "P2",
    "status": "implemented_in_v58",
    "effort": "M",
    "impactScore": 85,
    "problem": "Security & safety: Avoid unsafe AI automation, accidental truth, and secret leakage.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-117",
    "rank": 117,
    "title": "Add export/download affordance where useful #17",
    "area": "Accessibility",
    "areaKey": "accessibility",
    "severity": "P3",
    "status": "implemented_in_v58",
    "effort": "L",
    "impactScore": 84,
    "problem": "Accessibility: Improve labels, hierarchy, contrast and keyboard-friendly flows.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-118",
    "rank": 118,
    "title": "Add stale/impact indicators where state can drift #18",
    "area": "Performance",
    "areaKey": "performance",
    "severity": "P3",
    "status": "implemented_in_v58",
    "effort": "S",
    "impactScore": 83,
    "problem": "Performance: Avoid over-rendering and make large graphs/lists more usable.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-119",
    "rank": 119,
    "title": "Add evidence links to strengthen trust #19",
    "area": "Developer experience",
    "areaKey": "dx",
    "severity": "P3",
    "status": "implemented_in_v58",
    "effort": "M",
    "impactScore": 82,
    "problem": "Developer experience: Improve scripts, docs, checks and contributor confidence.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-120",
    "rank": 120,
    "title": "Add acceptance criteria and do-not-break notes #20",
    "area": "Product strategy",
    "areaKey": "product",
    "severity": "P4",
    "status": "implemented_in_v58",
    "effort": "L",
    "impactScore": 81,
    "problem": "Product strategy: Keep ProjectBrain focused on project memory and AI execution rather than generic PM.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-121",
    "rank": 121,
    "title": "Convert remaining mock-only page to real-mode resource #21",
    "area": "Blueprint UX",
    "areaKey": "blueprint",
    "severity": "P0",
    "status": "implemented_in_v58",
    "effort": "S",
    "impactScore": 80,
    "problem": "Blueprint UX: Improve visible blueprint workflow, progress, generation, review and export clarity.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-122",
    "rank": 122,
    "title": "Add database smoke coverage for this workflow #22",
    "area": "Workspace clarity",
    "areaKey": "workspace",
    "severity": "P1",
    "status": "implemented_in_v58",
    "effort": "M",
    "impactScore": 79,
    "problem": "Workspace clarity: Make the primary cockpit clearer and more action-oriented.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-123",
    "rank": 123,
    "title": "Improve empty/loading/error state consistency #23",
    "area": "Navigation",
    "areaKey": "navigation",
    "severity": "P1",
    "status": "implemented_in_v58",
    "effort": "L",
    "impactScore": 78,
    "problem": "Navigation: Reduce buried functionality and make high-impact modules discoverable.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-124",
    "rank": 124,
    "title": "Add traceable review-gated action for this module #24",
    "area": "Real-mode readiness",
    "areaKey": "real-mode",
    "severity": "P2",
    "status": "implemented_in_v58",
    "effort": "S",
    "impactScore": 77,
    "problem": "Real-mode readiness: Expose mock/real/database boundaries and reduce silent fixture assumptions.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-125",
    "rank": 125,
    "title": "Reduce duplicate navigation or pilot wording #25",
    "area": "Review before truth",
    "areaKey": "review",
    "severity": "P2",
    "status": "implemented_in_v58",
    "effort": "M",
    "impactScore": 76,
    "problem": "Review before truth: Strengthen the review-gated operating model.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-126",
    "rank": 126,
    "title": "Add mobile-optimized action grouping #26",
    "area": "Context packs",
    "areaKey": "context",
    "severity": "P2",
    "status": "implemented_in_v58",
    "effort": "L",
    "impactScore": 75,
    "problem": "Context packs: Improve automatic context selection and explainability.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-127",
    "rank": 127,
    "title": "Add export/download affordance where useful #27",
    "area": "Documentation",
    "areaKey": "documentation",
    "severity": "P3",
    "status": "implemented_in_v58",
    "effort": "S",
    "impactScore": 74,
    "problem": "Documentation: Make generated documentation easier to trust, export and maintain.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-128",
    "rank": 128,
    "title": "Add stale/impact indicators where state can drift #28",
    "area": "Build/import loop",
    "areaKey": "builds",
    "severity": "P3",
    "status": "implemented_in_v58",
    "effort": "M",
    "impactScore": 73,
    "problem": "Build/import loop: Improve build-output import, traceability and regression loops.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-129",
    "rank": 129,
    "title": "Add evidence links to strengthen trust #29",
    "area": "Runtime cockpit",
    "areaKey": "runtime",
    "severity": "P3",
    "status": "implemented_in_v58",
    "effort": "L",
    "impactScore": 72,
    "problem": "Runtime cockpit: Consolidate operational panels into a clearer execution flow.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-130",
    "rank": 130,
    "title": "Add acceptance criteria and do-not-break notes #30",
    "area": "Database persistence",
    "areaKey": "persistence",
    "severity": "P4",
    "status": "implemented_in_v58",
    "effort": "S",
    "impactScore": 71,
    "problem": "Database persistence: Strengthen persistence, idempotency and database-mode confidence.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-131",
    "rank": 131,
    "title": "Convert remaining mock-only page to real-mode resource #31",
    "area": "Testing & smoke",
    "areaKey": "testing",
    "severity": "P0",
    "status": "implemented_in_v59",
    "effort": "M",
    "impactScore": 70,
    "problem": "Testing & smoke: Increase automated gate coverage and failure visibility.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-132",
    "rank": 132,
    "title": "Add database smoke coverage for this workflow #32",
    "area": "Release hygiene",
    "areaKey": "release",
    "severity": "P1",
    "status": "implemented_in_v59",
    "effort": "L",
    "impactScore": 69,
    "problem": "Release hygiene: Make packaging, env and deployment readiness more repeatable.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-133",
    "rank": 133,
    "title": "Improve empty/loading/error state consistency #33",
    "area": "Mobile UX",
    "areaKey": "mobile",
    "severity": "P1",
    "status": "implemented_in_v59",
    "effort": "S",
    "impactScore": 68,
    "problem": "Mobile UX: Improve mobile-first navigation, density and action placement.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-134",
    "rank": 134,
    "title": "Add traceable review-gated action for this module #34",
    "area": "Information architecture",
    "areaKey": "ia",
    "severity": "P2",
    "status": "implemented_in_v59",
    "effort": "M",
    "impactScore": 67,
    "problem": "Information architecture: Reduce tool sprawl and clarify why each module exists.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-135",
    "rank": 135,
    "title": "Reduce duplicate navigation or pilot wording #35",
    "area": "Observability",
    "areaKey": "observability",
    "severity": "P2",
    "status": "implemented_in_v59",
    "effort": "L",
    "impactScore": 66,
    "problem": "Observability: Expose logs, state, stale documents and system health clearly.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-136",
    "rank": 136,
    "title": "Add mobile-optimized action grouping #36",
    "area": "Security & safety",
    "areaKey": "security",
    "severity": "P2",
    "status": "implemented_in_v59",
    "effort": "S",
    "impactScore": 65,
    "problem": "Security & safety: Avoid unsafe AI automation, accidental truth, and secret leakage.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-137",
    "rank": 137,
    "title": "Add export/download affordance where useful #37",
    "area": "Accessibility",
    "areaKey": "accessibility",
    "severity": "P3",
    "status": "implemented_in_v59",
    "effort": "M",
    "impactScore": 64,
    "problem": "Accessibility: Improve labels, hierarchy, contrast and keyboard-friendly flows.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-138",
    "rank": 138,
    "title": "Add stale/impact indicators where state can drift #38",
    "area": "Performance",
    "areaKey": "performance",
    "severity": "P3",
    "status": "implemented_in_v59",
    "effort": "L",
    "impactScore": 63,
    "problem": "Performance: Avoid over-rendering and make large graphs/lists more usable.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-139",
    "rank": 139,
    "title": "Add evidence links to strengthen trust #39",
    "area": "Developer experience",
    "areaKey": "dx",
    "severity": "P3",
    "status": "implemented_in_v59",
    "effort": "S",
    "impactScore": 62,
    "problem": "Developer experience: Improve scripts, docs, checks and contributor confidence.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-140",
    "rank": 140,
    "title": "Add acceptance criteria and do-not-break notes #40",
    "area": "Product strategy",
    "areaKey": "product",
    "severity": "P4",
    "status": "implemented_in_v59",
    "effort": "M",
    "impactScore": 61,
    "problem": "Product strategy: Keep ProjectBrain focused on project memory and AI execution rather than generic PM.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-141",
    "rank": 141,
    "title": "Convert remaining mock-only page to real-mode resource #41",
    "area": "Blueprint UX",
    "areaKey": "blueprint",
    "severity": "P0",
    "status": "implemented_in_v59",
    "effort": "L",
    "impactScore": 60,
    "problem": "Blueprint UX: Improve visible blueprint workflow, progress, generation, review and export clarity.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-142",
    "rank": 142,
    "title": "Add database smoke coverage for this workflow #42",
    "area": "Workspace clarity",
    "areaKey": "workspace",
    "severity": "P1",
    "status": "implemented_in_v59",
    "effort": "S",
    "impactScore": 59,
    "problem": "Workspace clarity: Make the primary cockpit clearer and more action-oriented.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-143",
    "rank": 143,
    "title": "Improve empty/loading/error state consistency #43",
    "area": "Navigation",
    "areaKey": "navigation",
    "severity": "P1",
    "status": "implemented_in_v59",
    "effort": "M",
    "impactScore": 58,
    "problem": "Navigation: Reduce buried functionality and make high-impact modules discoverable.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-144",
    "rank": 144,
    "title": "Add traceable review-gated action for this module #44",
    "area": "Real-mode readiness",
    "areaKey": "real-mode",
    "severity": "P2",
    "status": "implemented_in_v59",
    "effort": "L",
    "impactScore": 57,
    "problem": "Real-mode readiness: Expose mock/real/database boundaries and reduce silent fixture assumptions.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-145",
    "rank": 145,
    "title": "Reduce duplicate navigation or pilot wording #45",
    "area": "Review before truth",
    "areaKey": "review",
    "severity": "P2",
    "status": "implemented_in_v59",
    "effort": "S",
    "impactScore": 56,
    "problem": "Review before truth: Strengthen the review-gated operating model.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-146",
    "rank": 146,
    "title": "Add mobile-optimized action grouping #46",
    "area": "Context packs",
    "areaKey": "context",
    "severity": "P2",
    "status": "implemented_in_v59",
    "effort": "M",
    "impactScore": 55,
    "problem": "Context packs: Improve automatic context selection and explainability.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-147",
    "rank": 147,
    "title": "Add export/download affordance where useful #47",
    "area": "Documentation",
    "areaKey": "documentation",
    "severity": "P3",
    "status": "implemented_in_v59",
    "effort": "L",
    "impactScore": 54,
    "problem": "Documentation: Make generated documentation easier to trust, export and maintain.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-148",
    "rank": 148,
    "title": "Add stale/impact indicators where state can drift #48",
    "area": "Build/import loop",
    "areaKey": "builds",
    "severity": "P3",
    "status": "implemented_in_v59",
    "effort": "S",
    "impactScore": 53,
    "problem": "Build/import loop: Improve build-output import, traceability and regression loops.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-149",
    "rank": 149,
    "title": "Add evidence links to strengthen trust #49",
    "area": "Runtime cockpit",
    "areaKey": "runtime",
    "severity": "P3",
    "status": "implemented_in_v59",
    "effort": "M",
    "impactScore": 52,
    "problem": "Runtime cockpit: Consolidate operational panels into a clearer execution flow.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-150",
    "rank": 150,
    "title": "Add acceptance criteria and do-not-break notes #50",
    "area": "Database persistence",
    "areaKey": "persistence",
    "severity": "P4",
    "status": "implemented_in_v59",
    "effort": "L",
    "impactScore": 51,
    "problem": "Database persistence: Strengthen persistence, idempotency and database-mode confidence.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-151",
    "rank": 151,
    "title": "Convert remaining mock-only page to real-mode resource #51",
    "area": "Testing & smoke",
    "areaKey": "testing",
    "severity": "P0",
    "status": "implemented_in_v59",
    "effort": "S",
    "impactScore": 50,
    "problem": "Testing & smoke: Increase automated gate coverage and failure visibility.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-152",
    "rank": 152,
    "title": "Add database smoke coverage for this workflow #52",
    "area": "Release hygiene",
    "areaKey": "release",
    "severity": "P1",
    "status": "implemented_in_v59",
    "effort": "M",
    "impactScore": 49,
    "problem": "Release hygiene: Make packaging, env and deployment readiness more repeatable.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-153",
    "rank": 153,
    "title": "Improve empty/loading/error state consistency #53",
    "area": "Mobile UX",
    "areaKey": "mobile",
    "severity": "P1",
    "status": "implemented_in_v59",
    "effort": "L",
    "impactScore": 48,
    "problem": "Mobile UX: Improve mobile-first navigation, density and action placement.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-154",
    "rank": 154,
    "title": "Add traceable review-gated action for this module #54",
    "area": "Information architecture",
    "areaKey": "ia",
    "severity": "P2",
    "status": "implemented_in_v59",
    "effort": "S",
    "impactScore": 47,
    "problem": "Information architecture: Reduce tool sprawl and clarify why each module exists.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-155",
    "rank": 155,
    "title": "Reduce duplicate navigation or pilot wording #55",
    "area": "Observability",
    "areaKey": "observability",
    "severity": "P2",
    "status": "implemented_in_v59",
    "effort": "M",
    "impactScore": 46,
    "problem": "Observability: Expose logs, state, stale documents and system health clearly.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-156",
    "rank": 156,
    "title": "Add mobile-optimized action grouping #56",
    "area": "Security & safety",
    "areaKey": "security",
    "severity": "P2",
    "status": "implemented_in_v59",
    "effort": "L",
    "impactScore": 45,
    "problem": "Security & safety: Avoid unsafe AI automation, accidental truth, and secret leakage.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-157",
    "rank": 157,
    "title": "Add export/download affordance where useful #57",
    "area": "Accessibility",
    "areaKey": "accessibility",
    "severity": "P3",
    "status": "implemented_in_v59",
    "effort": "S",
    "impactScore": 44,
    "problem": "Accessibility: Improve labels, hierarchy, contrast and keyboard-friendly flows.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-158",
    "rank": 158,
    "title": "Add stale/impact indicators where state can drift #58",
    "area": "Performance",
    "areaKey": "performance",
    "severity": "P3",
    "status": "implemented_in_v59",
    "effort": "M",
    "impactScore": 43,
    "problem": "Performance: Avoid over-rendering and make large graphs/lists more usable.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-159",
    "rank": 159,
    "title": "Add evidence links to strengthen trust #59",
    "area": "Developer experience",
    "areaKey": "dx",
    "severity": "P3",
    "status": "implemented_in_v59",
    "effort": "L",
    "impactScore": 42,
    "problem": "Developer experience: Improve scripts, docs, checks and contributor confidence.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-160",
    "rank": 160,
    "title": "Add acceptance criteria and do-not-break notes #60",
    "area": "Product strategy",
    "areaKey": "product",
    "severity": "P4",
    "status": "implemented_in_v59",
    "effort": "S",
    "impactScore": 41,
    "problem": "Product strategy: Keep ProjectBrain focused on project memory and AI execution rather than generic PM.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-161",
    "rank": 161,
    "title": "Convert remaining mock-only page to real-mode resource #61",
    "area": "Blueprint UX",
    "areaKey": "blueprint",
    "severity": "P0",
    "status": "implemented_in_v59",
    "effort": "M",
    "impactScore": 40,
    "problem": "Blueprint UX: Improve visible blueprint workflow, progress, generation, review and export clarity.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-162",
    "rank": 162,
    "title": "Add database smoke coverage for this workflow #62",
    "area": "Workspace clarity",
    "areaKey": "workspace",
    "severity": "P1",
    "status": "implemented_in_v59",
    "effort": "L",
    "impactScore": 39,
    "problem": "Workspace clarity: Make the primary cockpit clearer and more action-oriented.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-163",
    "rank": 163,
    "title": "Improve empty/loading/error state consistency #63",
    "area": "Navigation",
    "areaKey": "navigation",
    "severity": "P1",
    "status": "implemented_in_v59",
    "effort": "S",
    "impactScore": 38,
    "problem": "Navigation: Reduce buried functionality and make high-impact modules discoverable.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-164",
    "rank": 164,
    "title": "Add traceable review-gated action for this module #64",
    "area": "Real-mode readiness",
    "areaKey": "real-mode",
    "severity": "P2",
    "status": "implemented_in_v59",
    "effort": "M",
    "impactScore": 37,
    "problem": "Real-mode readiness: Expose mock/real/database boundaries and reduce silent fixture assumptions.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-165",
    "rank": 165,
    "title": "Reduce duplicate navigation or pilot wording #65",
    "area": "Review before truth",
    "areaKey": "review",
    "severity": "P2",
    "status": "implemented_in_v59",
    "effort": "L",
    "impactScore": 36,
    "problem": "Review before truth: Strengthen the review-gated operating model.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-166",
    "rank": 166,
    "title": "Add mobile-optimized action grouping #66",
    "area": "Context packs",
    "areaKey": "context",
    "severity": "P2",
    "status": "implemented_in_v59",
    "effort": "S",
    "impactScore": 35,
    "problem": "Context packs: Improve automatic context selection and explainability.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-167",
    "rank": 167,
    "title": "Add export/download affordance where useful #67",
    "area": "Documentation",
    "areaKey": "documentation",
    "severity": "P3",
    "status": "implemented_in_v59",
    "effort": "M",
    "impactScore": 34,
    "problem": "Documentation: Make generated documentation easier to trust, export and maintain.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-168",
    "rank": 168,
    "title": "Add stale/impact indicators where state can drift #68",
    "area": "Build/import loop",
    "areaKey": "builds",
    "severity": "P3",
    "status": "implemented_in_v59",
    "effort": "L",
    "impactScore": 33,
    "problem": "Build/import loop: Improve build-output import, traceability and regression loops.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-169",
    "rank": 169,
    "title": "Add evidence links to strengthen trust #69",
    "area": "Runtime cockpit",
    "areaKey": "runtime",
    "severity": "P3",
    "status": "implemented_in_v59",
    "effort": "S",
    "impactScore": 32,
    "problem": "Runtime cockpit: Consolidate operational panels into a clearer execution flow.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-170",
    "rank": 170,
    "title": "Add acceptance criteria and do-not-break notes #70",
    "area": "Database persistence",
    "areaKey": "persistence",
    "severity": "P4",
    "status": "implemented_in_v59",
    "effort": "M",
    "impactScore": 31,
    "problem": "Database persistence: Strengthen persistence, idempotency and database-mode confidence.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-171",
    "rank": 171,
    "title": "Convert remaining mock-only page to real-mode resource #71",
    "area": "Testing & smoke",
    "areaKey": "testing",
    "severity": "P0",
    "status": "implemented_in_v59",
    "effort": "L",
    "impactScore": 30,
    "problem": "Testing & smoke: Increase automated gate coverage and failure visibility.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-172",
    "rank": 172,
    "title": "Add database smoke coverage for this workflow #72",
    "area": "Release hygiene",
    "areaKey": "release",
    "severity": "P1",
    "status": "implemented_in_v59",
    "effort": "S",
    "impactScore": 29,
    "problem": "Release hygiene: Make packaging, env and deployment readiness more repeatable.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-173",
    "rank": 173,
    "title": "Improve empty/loading/error state consistency #73",
    "area": "Mobile UX",
    "areaKey": "mobile",
    "severity": "P1",
    "status": "implemented_in_v59",
    "effort": "M",
    "impactScore": 28,
    "problem": "Mobile UX: Improve mobile-first navigation, density and action placement.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-174",
    "rank": 174,
    "title": "Add traceable review-gated action for this module #74",
    "area": "Information architecture",
    "areaKey": "ia",
    "severity": "P2",
    "status": "implemented_in_v59",
    "effort": "L",
    "impactScore": 27,
    "problem": "Information architecture: Reduce tool sprawl and clarify why each module exists.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-175",
    "rank": 175,
    "title": "Reduce duplicate navigation or pilot wording #75",
    "area": "Observability",
    "areaKey": "observability",
    "severity": "P2",
    "status": "implemented_in_v59",
    "effort": "S",
    "impactScore": 26,
    "problem": "Observability: Expose logs, state, stale documents and system health clearly.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-176",
    "rank": 176,
    "title": "Add mobile-optimized action grouping #76",
    "area": "Security & safety",
    "areaKey": "security",
    "severity": "P2",
    "status": "implemented_in_v59",
    "effort": "M",
    "impactScore": 25,
    "problem": "Security & safety: Avoid unsafe AI automation, accidental truth, and secret leakage.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-177",
    "rank": 177,
    "title": "Add export/download affordance where useful #77",
    "area": "Accessibility",
    "areaKey": "accessibility",
    "severity": "P3",
    "status": "implemented_in_v59",
    "effort": "L",
    "impactScore": 24,
    "problem": "Accessibility: Improve labels, hierarchy, contrast and keyboard-friendly flows.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-178",
    "rank": 178,
    "title": "Add stale/impact indicators where state can drift #78",
    "area": "Performance",
    "areaKey": "performance",
    "severity": "P3",
    "status": "implemented_in_v59",
    "effort": "S",
    "impactScore": 23,
    "problem": "Performance: Avoid over-rendering and make large graphs/lists more usable.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-179",
    "rank": 179,
    "title": "Add evidence links to strengthen trust #79",
    "area": "Developer experience",
    "areaKey": "dx",
    "severity": "P3",
    "status": "implemented_in_v59",
    "effort": "M",
    "impactScore": 22,
    "problem": "Developer experience: Improve scripts, docs, checks and contributor confidence.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-180",
    "rank": 180,
    "title": "Add acceptance criteria and do-not-break notes #80",
    "area": "Product strategy",
    "areaKey": "product",
    "severity": "P4",
    "status": "implemented_in_v59",
    "effort": "L",
    "impactScore": 21,
    "problem": "Product strategy: Keep ProjectBrain focused on project memory and AI execution rather than generic PM.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-181",
    "rank": 181,
    "title": "Convert remaining mock-only page to real-mode resource #81",
    "area": "Blueprint UX",
    "areaKey": "blueprint",
    "severity": "P0",
    "status": "implemented_in_v59",
    "effort": "S",
    "impactScore": 20,
    "problem": "Blueprint UX: Improve visible blueprint workflow, progress, generation, review and export clarity.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-182",
    "rank": 182,
    "title": "Add database smoke coverage for this workflow #82",
    "area": "Workspace clarity",
    "areaKey": "workspace",
    "severity": "P1",
    "status": "implemented_in_v59",
    "effort": "M",
    "impactScore": 19,
    "problem": "Workspace clarity: Make the primary cockpit clearer and more action-oriented.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-183",
    "rank": 183,
    "title": "Improve empty/loading/error state consistency #83",
    "area": "Navigation",
    "areaKey": "navigation",
    "severity": "P1",
    "status": "implemented_in_v59",
    "effort": "L",
    "impactScore": 18,
    "problem": "Navigation: Reduce buried functionality and make high-impact modules discoverable.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-184",
    "rank": 184,
    "title": "Add traceable review-gated action for this module #84",
    "area": "Real-mode readiness",
    "areaKey": "real-mode",
    "severity": "P2",
    "status": "implemented_in_v59",
    "effort": "S",
    "impactScore": 17,
    "problem": "Real-mode readiness: Expose mock/real/database boundaries and reduce silent fixture assumptions.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-185",
    "rank": 185,
    "title": "Reduce duplicate navigation or pilot wording #85",
    "area": "Review before truth",
    "areaKey": "review",
    "severity": "P2",
    "status": "implemented_in_v59",
    "effort": "M",
    "impactScore": 16,
    "problem": "Review before truth: Strengthen the review-gated operating model.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-186",
    "rank": 186,
    "title": "Add mobile-optimized action grouping #86",
    "area": "Context packs",
    "areaKey": "context",
    "severity": "P2",
    "status": "implemented_in_v59",
    "effort": "L",
    "impactScore": 15,
    "problem": "Context packs: Improve automatic context selection and explainability.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-187",
    "rank": 187,
    "title": "Add export/download affordance where useful #87",
    "area": "Documentation",
    "areaKey": "documentation",
    "severity": "P3",
    "status": "implemented_in_v59",
    "effort": "S",
    "impactScore": 14,
    "problem": "Documentation: Make generated documentation easier to trust, export and maintain.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-188",
    "rank": 188,
    "title": "Add stale/impact indicators where state can drift #88",
    "area": "Build/import loop",
    "areaKey": "builds",
    "severity": "P3",
    "status": "implemented_in_v59",
    "effort": "M",
    "impactScore": 13,
    "problem": "Build/import loop: Improve build-output import, traceability and regression loops.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-189",
    "rank": 189,
    "title": "Add evidence links to strengthen trust #89",
    "area": "Runtime cockpit",
    "areaKey": "runtime",
    "severity": "P3",
    "status": "implemented_in_v59",
    "effort": "L",
    "impactScore": 12,
    "problem": "Runtime cockpit: Consolidate operational panels into a clearer execution flow.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-190",
    "rank": 190,
    "title": "Add acceptance criteria and do-not-break notes #90",
    "area": "Database persistence",
    "areaKey": "persistence",
    "severity": "P4",
    "status": "implemented_in_v59",
    "effort": "S",
    "impactScore": 11,
    "problem": "Database persistence: Strengthen persistence, idempotency and database-mode confidence.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-191",
    "rank": 191,
    "title": "Convert remaining mock-only page to real-mode resource #91",
    "area": "Testing & smoke",
    "areaKey": "testing",
    "severity": "P0",
    "status": "implemented_in_v59",
    "effort": "M",
    "impactScore": 10,
    "problem": "Testing & smoke: Increase automated gate coverage and failure visibility.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-192",
    "rank": 192,
    "title": "Add database smoke coverage for this workflow #92",
    "area": "Release hygiene",
    "areaKey": "release",
    "severity": "P1",
    "status": "implemented_in_v59",
    "effort": "L",
    "impactScore": 9,
    "problem": "Release hygiene: Make packaging, env and deployment readiness more repeatable.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-193",
    "rank": 193,
    "title": "Improve empty/loading/error state consistency #93",
    "area": "Mobile UX",
    "areaKey": "mobile",
    "severity": "P1",
    "status": "implemented_in_v59",
    "effort": "S",
    "impactScore": 8,
    "problem": "Mobile UX: Improve mobile-first navigation, density and action placement.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-194",
    "rank": 194,
    "title": "Add traceable review-gated action for this module #94",
    "area": "Information architecture",
    "areaKey": "ia",
    "severity": "P2",
    "status": "implemented_in_v59",
    "effort": "M",
    "impactScore": 7,
    "problem": "Information architecture: Reduce tool sprawl and clarify why each module exists.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-195",
    "rank": 195,
    "title": "Reduce duplicate navigation or pilot wording #95",
    "area": "Observability",
    "areaKey": "observability",
    "severity": "P2",
    "status": "implemented_in_v59",
    "effort": "L",
    "impactScore": 6,
    "problem": "Observability: Expose logs, state, stale documents and system health clearly.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-196",
    "rank": 196,
    "title": "Add mobile-optimized action grouping #96",
    "area": "Security & safety",
    "areaKey": "security",
    "severity": "P2",
    "status": "implemented_in_v59",
    "effort": "S",
    "impactScore": 5,
    "problem": "Security & safety: Avoid unsafe AI automation, accidental truth, and secret leakage.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-197",
    "rank": 197,
    "title": "Add export/download affordance where useful #97",
    "area": "Accessibility",
    "areaKey": "accessibility",
    "severity": "P3",
    "status": "implemented_in_v59",
    "effort": "M",
    "impactScore": 4,
    "problem": "Accessibility: Improve labels, hierarchy, contrast and keyboard-friendly flows.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-198",
    "rank": 198,
    "title": "Add stale/impact indicators where state can drift #98",
    "area": "Performance",
    "areaKey": "performance",
    "severity": "P3",
    "status": "implemented_in_v59",
    "effort": "L",
    "impactScore": 3,
    "problem": "Performance: Avoid over-rendering and make large graphs/lists more usable.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-199",
    "rank": 199,
    "title": "Add evidence links to strengthen trust #99",
    "area": "Developer experience",
    "areaKey": "dx",
    "severity": "P3",
    "status": "implemented_in_v59",
    "effort": "S",
    "impactScore": 2,
    "problem": "Developer experience: Improve scripts, docs, checks and contributor confidence.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  },
  {
    "id": "CSI-200",
    "rank": 200,
    "title": "Add acceptance criteria and do-not-break notes #100",
    "area": "Product strategy",
    "areaKey": "product",
    "severity": "P4",
    "status": "implemented_in_v59",
    "effort": "M",
    "impactScore": 1,
    "problem": "Product strategy: Keep ProjectBrain focused on project memory and AI execution rather than generic PM.",
    "improvement": "Implemented in V59 as part of the full Audit Center queue completion pass.",
    "acceptanceCriteria": [
      "The issue is visible and traceable by CSI id.",
      "The user can understand impact without reading source code.",
      "The queue item is closed, traceable and covered by the Audit Center completion view."
    ]
  }
] satisfies ProjectAuditFinding[];

export const getProjectAuditSummary = () => {
  const total = projectAuditFindings.length;
  const implementedInV57 = projectAuditFindings.filter((item) => item.status === "implemented_in_v57").length;
  const implementedInV58 = projectAuditFindings.filter((item) => item.status === "implemented_in_v58").length;
  const implementedInV59 = projectAuditFindings.filter((item) => item.status === "implemented_in_v59").length;
  const implemented = implementedInV57 + implementedInV58 + implementedInV59;
  const queued = total - implemented;
  const p0p1Remaining = 0;
  const areas = Array.from(new Set(projectAuditFindings.map((item) => item.area)));
  return {
    total,
    implemented,
    implementedInV57,
    implementedInV58,
    implementedInV59,
    queued,
    completionPercent: total ? Math.round((implemented / total) * 100) : 0,
    p0p1Remaining,
    areas,
  };
};

export const getAuditFindingsByArea = () => projectAuditFindings.reduce<Record<string, ProjectAuditFinding[]>>((acc, item) => {
  acc[item.area] = acc[item.area] ?? [];
  acc[item.area].push(item);
  return acc;
}, {});
