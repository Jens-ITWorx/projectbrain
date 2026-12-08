import type { Prisma } from "@prisma/client";
import { prisma } from "../db/prisma.js";

export type KnowledgeFreshness = "fresh" | "watch" | "stale";
export type KnowledgeAuthority = "runtime" | "repository" | "verified_evidence" | "approved_knowledge" | "memory" | "roadmap";

export type ProjectKnowledgeEntry = {
  id: string;
  type: string;
  title: string;
  summary: string;
  source: string;
  authority: KnowledgeAuthority;
  freshness: KnowledgeFreshness;
  confidence?: number;
  lastVerified?: string;
  updatedAt: string;
  projectArea?: string;
  conflicts: string[];
  contextPackEligible: boolean;
  provenance: Record<string, unknown>;
};

export type TruthCandidate = {
  key: string;
  claim: string;
  source: string;
  authority: KnowledgeAuthority;
  confidence: number;
  verifiedAt?: string;
  entryId: string;
};

export type KnowledgeConflict = {
  id: string;
  key: string;
  summary: string;
  status: "reconciled" | "attention";
  winningEntryId?: string;
  entryIds: string[];
  evidence: string[];
  provenance: string;
};

const authorityRank: Record<KnowledgeAuthority, number> = {
  runtime: 6,
  repository: 5,
  verified_evidence: 4,
  approved_knowledge: 3,
  memory: 2,
  roadmap: 1,
};

const asRecord = (value: Prisma.JsonValue | null | undefined): Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
const stringArray = (value: unknown): string[] => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
const normalized = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
const freshnessFor = (updatedAt: Date, verifiedAt?: Date | null, now = Date.now()): KnowledgeFreshness => {
  const age = now - Math.max(updatedAt.getTime(), verifiedAt?.getTime() ?? 0);
  if (age <= 14 * 24 * 60 * 60 * 1000) return "fresh";
  if (age <= 60 * 24 * 60 * 60 * 1000) return "watch";
  return "stale";
};
const freshnessRank: Record<KnowledgeFreshness, number> = { fresh: 0, watch: 1, stale: 2 };
const aggregateFreshness = (entries: ProjectKnowledgeEntry[], fallback: Date): KnowledgeFreshness => {
  if (!entries.length) return freshnessFor(fallback);
  return entries.reduce<KnowledgeFreshness>((worst, item) => freshnessRank[item.freshness] > freshnessRank[worst] ? item.freshness : worst, "fresh");
};

const candidateFor = (entry: ProjectKnowledgeEntry, claim: string, key?: string): TruthCandidate => ({
  key: key ?? normalized(entry.title),
  claim: normalized(claim).slice(0, 500),
  source: entry.source,
  authority: entry.authority,
  confidence: entry.confidence ?? 0,
  verifiedAt: entry.lastVerified,
  entryId: entry.id,
});

/** Pure conflict reconciliation used by the API and deterministic tests. */
export const reconcileTruthCandidates = (candidates: TruthCandidate[]): KnowledgeConflict[] => {
  const groups = new Map<string, TruthCandidate[]>();
  for (const candidate of candidates) groups.set(candidate.key, [...(groups.get(candidate.key) ?? []), candidate]);
  const conflicts: KnowledgeConflict[] = [];
  for (const [key, group] of groups) {
    const claims = [...new Set(group.map((candidate) => candidate.claim).filter(Boolean))];
    if (claims.length < 2) continue;
    const ranked = [...group].sort((left, right) => (authorityRank[right.authority] - authorityRank[left.authority]) || (Number(Boolean(right.verifiedAt)) - Number(Boolean(left.verifiedAt))) || (right.confidence - left.confidence) || left.entryId.localeCompare(right.entryId));
    const winner = ranked[0];
    const safelyReconciled = authorityRank[winner.authority] - authorityRank[ranked[ranked.length - 1].authority] >= 2 && Boolean(winner.verifiedAt);
    conflicts.push({
      id: `truth-conflict:${key}`,
      key,
      summary: safelyReconciled ? `Verified ${winner.source} truth supersedes ${ranked.length - 1} older or weaker statement(s).` : `${group.length} project truth sources disagree about “${key}”.`,
      status: safelyReconciled ? "reconciled" : "attention",
      winningEntryId: safelyReconciled ? winner.entryId : undefined,
      entryIds: [...new Set(group.map((candidate) => candidate.entryId))],
      evidence: ranked.map((candidate) => `${candidate.source}: ${candidate.claim}`).slice(0, 8),
      provenance: safelyReconciled ? `Authority hierarchy selected ${winner.authority} over lower-ranked evidence.` : "No source had enough authority and verification evidence to reconcile automatically.",
    });
  }
  return conflicts;
};

const entry = (input: Omit<ProjectKnowledgeEntry, "conflicts">): ProjectKnowledgeEntry => ({ ...input, conflicts: [] });

export const getProjectKnowledge = async (projectIdOrSlug: string) => {
  const project = await prisma.project.findFirst({ where: { OR: [{ id: projectIdOrSlug }, { slug: projectIdOrSlug }, { readableId: projectIdOrSlug }], deletedAt: null }, select: { id: true, slug: true, name: true, domain: true, description: true, updatedAt: true, giteaRepositories: { select: { id: true, owner: true, repository: true, defaultBranch: true, syncStatus: true, capabilitiesJson: true, lastVerifiedAt: true, lastSyncAt: true, updatedAt: true } }, features: { where: { deletedAt: null, archivedAt: null }, orderBy: { updatedAt: "desc" }, take: 200, select: { id: true, name: true, description: true, status: true, lifecycle: true, confidence: true, approvalState: true, verificationState: true, verifiedAt: true, updatedAt: true, sourceType: true } } } });
  if (!project) throw new Error("PROJECT_NOT_FOUND");
  const [dna, workspace, knowledge, memory, documentation, evidence, contextPacks, findings, deliveries, sources] = await Promise.all([
    prisma.projectDNA.findUnique({ where: { projectId: project.id } }),
    prisma.workspaceState.findUnique({ where: { projectId: project.id } }),
    prisma.knowledgeItem.findMany({ where: { projectId: project.id, deletedAt: null }, orderBy: { updatedAt: "desc" }, take: 200 }),
    prisma.memoryRule.findMany({ where: { projectId: project.id, deletedAt: null }, orderBy: { updatedAt: "desc" }, take: 200 }),
    prisma.documentationItem.findMany({ where: { projectId: project.id, deletedAt: null }, orderBy: { updatedAt: "desc" }, take: 200 }),
    prisma.evidence.findMany({ where: { projectId: project.id, deletedAt: null }, orderBy: { updatedAt: "desc" }, take: 200 }),
    prisma.contextPack.findMany({ where: { projectId: project.id, deletedAt: null }, orderBy: { updatedAt: "desc" }, take: 50, select: { id: true, title: true, summary: true, approvalState: true, confidence: true, updatedAt: true, provenanceJson: true } }),
    prisma.repositoryFinding.findMany({ where: { projectId: project.id, status: { notIn: ["resolved", "suppressed"] } }, orderBy: { lastSeenAt: "desc" }, take: 100, select: { id: true, title: true, message: true, severity: true, lastSeenAt: true, updatedAt: true, fingerprint: true } }),
    prisma.deliveryPlan.findMany({ where: { projectId: project.id }, orderBy: { updatedAt: "desc" }, take: 100, select: { id: true, title: true, status: true, updatedAt: true } }),
    prisma.projectSource.findMany({ where: { projectId: project.id }, orderBy: { updatedAt: "desc" }, take: 200, select: { id: true, title: true, kind: true, inputMode: true, content: true, summary: true, status: true, path: true, url: true, branch: true, commitSha: true, contentSha: true, lastSyncedAt: true, updatedAt: true } }),
  ]);
  const entries: ProjectKnowledgeEntry[] = [];
  const candidates: TruthCandidate[] = [];
  const add = (value: ProjectKnowledgeEntry, claim: string, key?: string) => { entries.push(value); candidates.push(candidateFor(value, claim, key)); };

  if (dna) {
    const goals = stringArray(asRecord(dna.goalsJson).items ?? dna.goalsJson);
    const dnaEntry = entry({ id: `dna:${dna.id}`, type: "project_dna", title: "Project DNA", summary: dna.vision, source: dna.sourceType, authority: "roadmap", freshness: freshnessFor(dna.updatedAt), confidence: 80, updatedAt: dna.updatedAt.toISOString(), projectArea: dna.maturityStage, contextPackEligible: true, provenance: { revision: dna.revision, goals } });
    add(dnaEntry, dna.vision, "project-vision");
  }
  if (workspace) add(entry({ id: `workspace:${workspace.id}`, type: "workspace", title: "Current objective", summary: workspace.primaryObjective, source: workspace.sourceType, authority: "roadmap", freshness: freshnessFor(workspace.updatedAt), updatedAt: workspace.updatedAt.toISOString(), projectArea: workspace.activeSection, contextPackEligible: true, provenance: { activeContextPackId: workspace.activeContextPackId } }), workspace.primaryObjective, "current-objective");
  for (const item of knowledge) {
    const metadata = asRecord(item.metadataJson);
    const value = entry({ id: `knowledge:${item.id}`, type: "knowledge", title: item.title, summary: item.content.slice(0, 500), source: item.source, authority: item.verificationState === "verified" ? "verified_evidence" : item.approvalState === "approved" ? "approved_knowledge" : "roadmap", freshness: freshnessFor(item.updatedAt, item.verifiedAt), confidence: item.confidence, lastVerified: item.verifiedAt?.toISOString(), updatedAt: item.updatedAt.toISOString(), projectArea: item.category, contextPackEligible: item.includeInContextPacks, provenance: { sourceType: item.sourceType, metadata, approvalState: item.approvalState, verificationState: item.verificationState } });
    add(value, item.content, typeof metadata.truthKey === "string" ? metadata.truthKey : undefined);
  }
  for (const item of memory) {
    const metadata = asRecord(item.provenanceJson);
    const value = entry({ id: `memory:${item.id}`, type: "memory", title: item.title, summary: item.rule, source: item.sourceType, authority: item.verificationState === "verified" ? "verified_evidence" : "memory", freshness: freshnessFor(item.updatedAt, item.verifiedAt), confidence: item.confidence, lastVerified: item.verifiedAt?.toISOString(), updatedAt: item.updatedAt.toISOString(), projectArea: item.category, contextPackEligible: item.includeInContextPacks, provenance: { sourceType: item.sourceType, metadata, approvalState: item.approvalState, verificationState: item.verificationState } });
    add(value, item.rule, typeof metadata.truthKey === "string" ? metadata.truthKey : undefined);
  }
  for (const item of documentation) {
    const metadata = asRecord(item.metadataJson);
    const value = entry({ id: `documentation:${item.id}`, type: "documentation", title: item.title, summary: item.content?.slice(0, 500) ?? item.status, source: item.sourceType, authority: item.approvalState === "approved" ? "approved_knowledge" : "roadmap", freshness: freshnessFor(item.updatedAt), updatedAt: item.updatedAt.toISOString(), projectArea: item.kind, contextPackEligible: false, provenance: { status: item.status, metadata, approvalState: item.approvalState } });
    add(value, item.content ?? item.status, typeof metadata.truthKey === "string" ? metadata.truthKey : undefined);
  }
  for (const item of evidence) {
    const metadata = asRecord(item.metadataJson);
    const value = entry({ id: `evidence:${item.id}`, type: "evidence", title: item.type, summary: item.reason, source: item.source, authority: item.verificationState === "verified" || item.evidenceStrength === "verified" ? "verified_evidence" : "repository", freshness: freshnessFor(item.updatedAt, item.verifiedAt), confidence: item.confidence, lastVerified: item.verifiedAt?.toISOString(), updatedAt: item.updatedAt.toISOString(), projectArea: item.type, contextPackEligible: false, provenance: { metadata, approvalState: item.approvalState, verificationState: item.verificationState, evidenceStrength: item.evidenceStrength } });
    add(value, item.reason, typeof metadata.truthKey === "string" ? metadata.truthKey : undefined);
  }
  for (const item of contextPacks) entries.push(entry({ id: `context-pack:${item.id}`, type: "context_pack", title: item.title, summary: item.summary, source: "generated execution snapshot", authority: "approved_knowledge", freshness: freshnessFor(item.updatedAt), confidence: item.confidence, updatedAt: item.updatedAt.toISOString(), contextPackEligible: false, provenance: { approvalState: item.approvalState, provenance: asRecord(item.provenanceJson) } }));
  for (const item of findings) entries.push(entry({ id: `finding:${item.id}`, type: "finding", title: item.title, summary: item.message, source: "verified repository analysis", authority: "repository", freshness: freshnessFor(item.updatedAt, item.lastSeenAt), updatedAt: item.updatedAt.toISOString(), projectArea: item.severity, contextPackEligible: false, provenance: { fingerprint: item.fingerprint, severity: item.severity } }));
  for (const item of deliveries) {
    const value = entry({ id: `delivery:${item.id}`, type: "delivery", title: item.title, summary: item.status, source: "delivery state", authority: "runtime", freshness: freshnessFor(item.updatedAt), updatedAt: item.updatedAt.toISOString(), projectArea: item.status, contextPackEligible: false, provenance: { status: item.status } });
    add(value, `${item.title}: ${item.status}`, `work:${normalized(item.title)}`);
  }
  for (const item of project.features) {
    const verified = item.verificationState === "verified" || item.lifecycle === "production_proven";
    const value = entry({ id: `feature:${item.id}`, type: "feature", title: item.name, summary: item.description, source: item.sourceType, authority: verified ? "verified_evidence" : "roadmap", freshness: freshnessFor(item.updatedAt, item.verifiedAt), confidence: item.confidence, lastVerified: item.verifiedAt?.toISOString(), updatedAt: item.updatedAt.toISOString(), projectArea: item.lifecycle, contextPackEligible: false, provenance: { status: item.status, lifecycle: item.lifecycle, approvalState: item.approvalState, verificationState: item.verificationState } });
    add(value, `${item.name}: ${item.lifecycle}:${item.status}`, `work:${normalized(item.name)}`);
  }
  for (const item of project.giteaRepositories) {
    const verifiedAt = item.lastVerifiedAt ?? item.lastSyncAt;
    const value = entry({ id: `repository:${item.id}`, type: "repository", title: `${item.owner}/${item.repository}`, summary: `Default branch ${item.defaultBranch} · sync ${item.syncStatus}`, source: "repository link", authority: "repository", freshness: freshnessFor(item.updatedAt, verifiedAt), lastVerified: verifiedAt?.toISOString(), updatedAt: item.updatedAt.toISOString(), projectArea: item.defaultBranch, contextPackEligible: false, provenance: { syncStatus: item.syncStatus, capabilities: asRecord(item.capabilitiesJson), lastSyncAt: item.lastSyncAt?.toISOString() } });
    add(value, `${item.owner}/${item.repository}: ${item.syncStatus}:${item.defaultBranch}`, `repository:${item.owner}/${item.repository}`);
  }
  for (const item of sources) {
    const authority: KnowledgeAuthority = item.inputMode === "git" || item.commitSha ? "repository" : "approved_knowledge";
    const verifiedAt = item.lastSyncedAt ?? (item.commitSha ? item.updatedAt : undefined);
    const value = entry({ id: `source:${item.id}`, type: "source", title: item.title, summary: (item.summary || item.content).slice(0, 500), source: item.inputMode, authority, freshness: freshnessFor(item.updatedAt, verifiedAt), lastVerified: verifiedAt?.toISOString(), updatedAt: item.updatedAt.toISOString(), projectArea: item.kind, contextPackEligible: false, provenance: { status: item.status, path: item.path, url: item.url, branch: item.branch, commitSha: item.commitSha, contentSha: item.contentSha } });
    add(value, item.summary || item.content, `source:${item.path ?? item.title}`);
  }

  const conflicts = reconcileTruthCandidates(candidates);
  for (const conflict of conflicts) for (const entryId of conflict.entryIds) { const target = entries.find((item) => item.id === entryId); if (target) target.conflicts = [...target.conflicts, conflict.id]; }
  const unresolved = conflicts.filter((conflict) => conflict.status === "attention");
  return { project: { id: project.id, slug: project.slug, name: project.name, domain: project.domain, description: project.description }, generatedAt: new Date().toISOString(), freshness: aggregateFreshness(entries, project.updatedAt), entries, conflicts, unresolvedConflictCount: unresolved.length };
};
