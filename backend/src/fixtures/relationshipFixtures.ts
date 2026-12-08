import type {
  CreateRelationshipRequestDto,
  RelationshipDto,
  RelationshipListFilters,
  TrustMetadataDto,
} from "../types/api.js";

const trustNow = "2026-06-04T09:00:00Z";
let relationshipCounter = 3;

const trust = (confidence: number): TrustMetadataDto => ({
  source: "deterministic relationship fixture",
  confidence,
  evidence: [],
  lastChecked: trustNow,
  approvalState: "pending",
});

export const relationshipFixtures: RelationshipDto[] = [
  {
    id: "rel-wide-01",
    projectId: "widefrog",
    from: "f-auth-mfa",
    to: "R-SEC-02",
    type: "depends_on",
    rationale:
      "MFA implementation depends on global API error handling staying stable.",
    strength: 5,
    confidence: 92,
    source: "fixture-analysis",
    trust: trust(92),
    createdAt: "2026-06-03T12:00:00Z",
  },
  {
    id: "rel-wide-02",
    projectId: "widefrog",
    from: "cp-widefrog-core",
    to: "f-auth-mfa",
    type: "references",
    rationale: "The core context pack references MFA as active implementation context.",
    strength: 4,
    confidence: 88,
    source: "fixture-analysis",
    trust: trust(88),
    createdAt: "2026-06-03T12:30:00Z",
  },
];

export const listRelationshipsForProject = (
  projectId: string,
): RelationshipDto[] =>
  relationshipFixtures.filter(
    (relationship) =>
      relationship.projectId === projectId && relationship.deletedAt === undefined,
  );

export const findRelationship = (
  projectId: string,
  relationshipId: string,
): RelationshipDto | undefined =>
  relationshipFixtures.find(
    (relationship) =>
      relationship.projectId === projectId &&
      relationship.id === relationshipId &&
      relationship.deletedAt === undefined,
  );

export const applyRelationshipFilters = (
  relationships: RelationshipDto[],
  filters: RelationshipListFilters,
): RelationshipDto[] =>
  relationships.filter((relationship) => {
    if (filters.from && relationship.from !== filters.from) return false;
    if (filters.to && relationship.to !== filters.to) return false;
    if (filters.type?.length && !filters.type.includes(relationship.type)) {
      return false;
    }
    if (
      filters.confidence !== undefined &&
      relationship.confidence !== filters.confidence
    ) {
      return false;
    }
    if (filters.strength !== undefined && relationship.strength !== filters.strength) {
      return false;
    }

    return true;
  });

export const createRelationship = (
  projectId: string,
  body: CreateRelationshipRequestDto,
): RelationshipDto => {
  const createdAt = new Date().toISOString();
  const confidence = body.confidence ?? 75;
  const relationship: RelationshipDto = {
    id: `rel-${projectId}-${relationshipCounter++}`,
    projectId,
    from: body.from.trim(),
    to: body.to.trim(),
    type: body.type,
    rationale: body.rationale.trim(),
    strength: body.strength ?? 3,
    confidence,
    source: "deterministic relationship create",
    trust: {
      source: "deterministic relationship create",
      confidence,
      evidence: [],
      lastChecked: createdAt,
      approvalState: "pending",
    },
    createdAt,
  };

  relationshipFixtures.push(relationship);
  return relationship;
};

export const deleteRelationship = (
  projectId: string,
  relationshipId: string,
): RelationshipDto | undefined => {
  const relationship = findRelationship(projectId, relationshipId);
  if (!relationship) return undefined;

  relationship.deletedAt = new Date().toISOString();
  return relationship;
};
