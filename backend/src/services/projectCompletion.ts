import type { Prisma } from "@prisma/client";
import { prisma } from "../db/prisma.js";
import { normalizeAutonomyState } from "../repositories/autonomyRepository.js";
import { getProjectWorkGraph, type WorkGraphSnapshot } from "./workGraph.js";

export type CompletionRequirementKey = "committed_scope" | "validations_green" | "ux_verification" | "documentation_current" | "release_candidate" | "deployment_completed" | "runtime_verified" | "backup_rollback_evidence";

export type CompletionRequirement = {
  key: CompletionRequirementKey;
  label: string;
  description: string;
  required: boolean;
  satisfied: boolean;
  evidence: string[];
};

export type ProjectCompletionEvaluation = {
  status: "incomplete" | "complete";
  satisfiedCount: number;
  requirementCount: number;
  requirements: CompletionRequirement[];
  evaluatedAt: string;
  lastEvidenceAt?: string;
  summary: string;
};

export type AutonomySimulation = {
  generatedAt: string;
  phases: Array<{ title: string; status: string; committedWork: number; runnableWork: number; blockedWork: number }>;
  committedWorkCount: number;
  runnableWorkCount: number;
  blockedWorkCount: number;
  expectedRepositoryChanges: number;
  likelyDeliveries: number;
  highRiskOperations: number;
  expectedHumanDecisions: number;
  deploymentPermission: "not_requested" | "allowed" | "blocked";
  risks: string[];
  summary: string;
};

const defaultRequirements: Array<Omit<CompletionRequirement, "satisfied" | "evidence">> = [
  { key: "committed_scope", label: "Committed work complete", description: "Required and committed work has a completion state and evidence.", required: true },
  { key: "validations_green", label: "Validations green", description: "The validations attached to committed deliveries have passed.", required: true },
  { key: "ux_verification", label: "UX verified", description: "The user-facing flow has explicit verification evidence.", required: false },
  { key: "documentation_current", label: "Documentation current", description: "The documentation required by this project is current.", required: false },
  { key: "release_candidate", label: "Release candidate ready", description: "Committed repository changes have a merged or verified delivery.", required: false },
  { key: "deployment_completed", label: "Deployment completed", description: "The requested deployment has recorded evidence.", required: false },
  { key: "runtime_verified", label: "Runtime verified", description: "The deployed revision has representative runtime proof.", required: false },
  { key: "backup_rollback_evidence", label: "Backup and rollback evidence", description: "Backup or rollback proof exists where the project requires it.", required: false },
];

const json = (value: unknown): Prisma.InputJsonValue => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
const asRecord = (value: unknown): Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
const asArray = (value: unknown) => Array.isArray(value) ? value : [];
const asBoolean = (value: unknown, fallback: boolean) => typeof value === "boolean" ? value : fallback;

export const deliveryValidationsAreGreen = (validationCommands: unknown, validations: Array<{ status: string }>) => {
  const commands = asArray(validationCommands);
  if (!commands.length) return validations.every((validation) => validation.status === "passed");
  return validations.length > 0 && validations.every((validation) => validation.status === "passed");
};

const getProject = async (projectIdOrSlug: string) => {
  const project = await prisma.project.findFirst({
    where: { deletedAt: null, OR: [{ id: projectIdOrSlug }, { slug: projectIdOrSlug }, { readableId: projectIdOrSlug }] },
    select: {
      id: true,
      workspaceState: { select: { notesJson: true } },
      definitionOfDone: true,
      deliveryPlans: { select: { id: true, status: true, validationCommandsJson: true, runs: { select: { mergeCommitSha: true, validations: { select: { status: true, command: true } } } } } },
      evidence: { select: { type: true, verificationState: true, evidenceStrength: true, verifiedAt: true, lastSeen: true } },
      documentationItems: { select: { status: true, updatedAt: true, deletedAt: true } },
      releaseEvidenceRecords: { select: { kind: true, status: true, verificationState: true, capturedAt: true, verifiedAt: true } },
    },
  });
  if (!project) throw new Error("PROJECT_NOT_FOUND");
  return project;
};

const contractRequirements = (raw: unknown): Array<Omit<CompletionRequirement, "satisfied" | "evidence">> => {
  const values = asArray(raw);
  if (!values.length) return defaultRequirements;
  const byKey = new Map(defaultRequirements.map((requirement) => [requirement.key, requirement]));
  return values.map((value) => {
    const row = asRecord(value);
    const key = String(row.key) as CompletionRequirementKey;
    const fallback = byKey.get(key);
    return {
      key,
      label: typeof row.label === "string" ? row.label : fallback?.label ?? key,
      description: typeof row.description === "string" ? row.description : fallback?.description ?? "Explicit project completion requirement.",
      required: asBoolean(row.required, fallback?.required ?? true),
    };
  }).filter((requirement) => defaultRequirements.some((candidate) => candidate.key === requirement.key));
};

const evaluateRequirements = (contract: Array<Omit<CompletionRequirement, "satisfied" | "evidence">>, project: Awaited<ReturnType<typeof getProject>>, graph: WorkGraphSnapshot): CompletionRequirement[] => {
  const committed = graph.nodes.filter((node) => node.scope === "required" || node.scope === "committed");
  const activeCommitted = committed.filter((node) => node.executionEligibility !== "superseded");
  const committedComplete = activeCommitted.length === 0 || activeCommitted.every((node) => node.executionEligibility === "done");
  const validations = project.deliveryPlans.flatMap((delivery) => delivery.runs.flatMap((run) => run.validations));
  const validationsGreen = project.deliveryPlans.length === 0 || project.deliveryPlans.filter((delivery) => !["draft", "cancelled"].includes(delivery.status)).every((delivery) => deliveryValidationsAreGreen(delivery.validationCommandsJson, delivery.runs.flatMap((run) => run.validations)));
  const uxEvidence = project.evidence.filter((evidence) => /ux|browser|accessibility|mobile/i.test(evidence.type) && (evidence.verificationState === "verified" || evidence.evidenceStrength === "verified"));
  const docsCurrent = project.documentationItems.length > 0 && project.documentationItems.every((item) => !item.deletedAt && !["stale", "draft"].includes(item.status));
  const releaseCandidate = project.deliveryPlans.length === 0 || project.deliveryPlans.filter((delivery) => !["draft", "cancelled"].includes(delivery.status)).every((delivery) => ["merged", "verified", "released"].includes(delivery.status));
  const deploymentEvidence = project.releaseEvidenceRecords.filter((record) => /deploy/i.test(record.kind) && record.verificationState === "verified");
  const runtimeEvidence = project.releaseEvidenceRecords.filter((record) => /runtime|smoke|health|readiness/i.test(record.kind) && record.verificationState === "verified");
  const backupEvidence = project.releaseEvidenceRecords.filter((record) => /backup|rollback/i.test(record.kind) && record.verificationState === "verified");
  const facts: Record<CompletionRequirementKey, { satisfied: boolean; evidence: string[] }> = {
    committed_scope: { satisfied: committedComplete, evidence: activeCommitted.filter((node) => node.executionEligibility === "done").map((node) => node.title) },
    validations_green: { satisfied: validationsGreen, evidence: validations.filter((validation) => validation.status === "passed").map((validation) => validation.command) },
    ux_verification: { satisfied: uxEvidence.length > 0, evidence: uxEvidence.map((evidence) => evidence.type) },
    documentation_current: { satisfied: docsCurrent, evidence: project.documentationItems.map((item) => item.status) },
    release_candidate: { satisfied: releaseCandidate, evidence: project.deliveryPlans.filter((delivery) => ["merged", "verified", "released"].includes(delivery.status)).map((delivery) => delivery.id) },
    deployment_completed: { satisfied: deploymentEvidence.length > 0, evidence: deploymentEvidence.map((record) => record.kind) },
    runtime_verified: { satisfied: runtimeEvidence.length > 0, evidence: runtimeEvidence.map((record) => record.kind) },
    backup_rollback_evidence: { satisfied: backupEvidence.length > 0, evidence: backupEvidence.map((record) => record.kind) },
  };
  return contract.map((requirement) => ({ ...requirement, ...facts[requirement.key] }));
};

export const evaluateProjectCompletion = async (projectIdOrSlug: string, actor = "system"): Promise<ProjectCompletionEvaluation> => {
  const project = await getProject(projectIdOrSlug);
  const graph = await getProjectWorkGraph(project.id);
  const contract = contractRequirements(project.definitionOfDone?.requirementsJson);
  const requirements = evaluateRequirements(contract, project, graph);
  const required = requirements.filter((requirement) => requirement.required);
  const satisfiedCount = requirements.filter((requirement) => requirement.satisfied).length;
  const status = required.every((requirement) => requirement.satisfied) ? "complete" : "incomplete";
  const evaluatedAt = new Date().toISOString();
  const evidenceDates = [...project.releaseEvidenceRecords.map((record) => record.verifiedAt ?? record.capturedAt), ...project.evidence.map((evidence) => evidence.verifiedAt ?? evidence.lastSeen)].map((date) => date.getTime());
  const lastEvidenceAt = evidenceDates.length ? new Date(Math.max(...evidenceDates)).toISOString() : undefined;
  const summary = status === "complete" ? "Required and committed work meets the configured Definition of Done." : `${required.filter((requirement) => !requirement.satisfied).length} required completion requirement(s) remain.`;
  const data = { status, satisfiedCount, requirementCount: requirements.length, requirements, evaluatedAt, ...(lastEvidenceAt ? { lastEvidenceAt } : {}), summary } satisfies ProjectCompletionEvaluation;
  await prisma.projectDefinitionOfDone.upsert({
    where: { projectId: project.id },
    create: { projectId: project.id, requirementsJson: json(contract), scopePolicyJson: json({ automaticPromotionReasons: ["defect", "correctness", "security_blocker", "release_blocker", "committed_requirement"] }), status, satisfiedCount, requirementCount: requirements.length, lastEvaluatedAt: new Date(evaluatedAt), ...(lastEvidenceAt ? { lastEvidenceAt: new Date(lastEvidenceAt) } : {}), evaluationJson: json(data), createdBy: actor, updatedBy: actor },
    update: { status, satisfiedCount, requirementCount: requirements.length, lastEvaluatedAt: new Date(evaluatedAt), ...(lastEvidenceAt ? { lastEvidenceAt: new Date(lastEvidenceAt) } : {}), evaluationJson: json(data), updatedBy: actor },
  });
  return data;
};

export const saveProjectDefinitionOfDone = async (projectIdOrSlug: string, input: { requirements: Array<{ key: CompletionRequirementKey; label?: string; description?: string; required?: boolean }> }, actor = "owner") => {
  const project = await getProject(projectIdOrSlug);
  const requirements = contractRequirements(input.requirements);
  await prisma.projectDefinitionOfDone.upsert({
    where: { projectId: project.id },
    create: { projectId: project.id, requirementsJson: json(requirements), scopePolicyJson: json({ automaticPromotionReasons: ["defect", "correctness", "security_blocker", "release_blocker", "committed_requirement"] }), createdBy: actor, updatedBy: actor },
    update: { requirementsJson: json(requirements), updatedBy: actor },
  });
  return evaluateProjectCompletion(project.id, actor);
};

export const simulateAutonomy = async (projectIdOrSlug: string): Promise<AutonomySimulation> => {
  const project = await getProject(projectIdOrSlug);
  const graph = await getProjectWorkGraph(project.id);
  const state = normalizeAutonomyState(asRecord(asRecord(project.workspaceState?.notesJson).autonomy));
  const roadmapPhases = state.roadmap?.phases ?? [];
  const phases = roadmapPhases.map((phase) => {
    const nodes = graph.nodes.filter((node) => node.phase === phase.title);
    return { title: phase.title, status: phase.status, committedWork: nodes.filter((node) => node.scope === "required" || node.scope === "committed").length, runnableWork: nodes.filter((node) => node.executionEligibility === "ready").length, blockedWork: nodes.filter((node) => ["blocked", "waiting", "needs_user"].includes(node.executionEligibility)).length };
  });
  const committed = graph.nodes.filter((node) => node.scope === "required" || node.scope === "committed");
  const risks = graph.nodes.filter((node) => ["high", "critical"].includes(node.risk) && node.executionEligibility !== "done").map((node) => node.title).slice(0, 10);
  const deploymentPermission = asRecord(asRecord(project.workspaceState?.notesJson).automation).deploy === true ? "allowed" : asRecord(asRecord(project.workspaceState?.notesJson).automation).deploy === false ? "blocked" : "not_requested";
  const expectedRepositoryChanges = committed.filter((node) => ["feature", "bug", "remediation", "delivery", "release"].includes(node.type)).length;
  const expectedHumanDecisions = graph.nodes.filter((node) => node.executionEligibility === "needs_user").length;
  const summary = `${committed.length} committed work item(s), ${graph.ready.length} runnable now, ${graph.blockers.length} blocked or waiting, and ${expectedHumanDecisions} human decision(s) expected.`;
  return { generatedAt: new Date().toISOString(), phases, committedWorkCount: committed.length, runnableWorkCount: graph.ready.length, blockedWorkCount: graph.blockers.length, expectedRepositoryChanges, likelyDeliveries: project.deliveryPlans.length || expectedRepositoryChanges, highRiskOperations: risks.length, expectedHumanDecisions, deploymentPermission, risks, summary };
};
