import { createHash } from "node:crypto";
import type { AppEnv } from "../../config/env.js";
import { GiteaApiError, type GiteaClient } from "./client.js";
import type { GiteaBranchProtection, GiteaRepository, GiteaPullRequestReview } from "./types.js";
import type { LinkedRepository } from "./service.js";

const MAX_BYTES = 65_536;
const MAX_POLICIES = 256;
const OWNER_OR_NAME = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,119}$/;
const DEFAULT_BRANCH = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,299}$/;
const SHA = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i;
const MAX_JSON_DEPTH = 32;
const REVIEW_STATES = new Set(["APPROVED", "REQUEST_CHANGES", "REJECTED", "COMMENT", "PENDING", "DISMISSED"]);

export type DeliveryMergePolicy = Readonly<{
  validationMode: "ci_v1" | "protected_source";
  repositoryId?: number;
  policySha256?: string;
  owner?: string;
  name?: string;
  defaultBranch?: string;
}>;

type GiteaMergePolicyConfig = Readonly<{
  owner: string;
  name: string;
  repository_id: number;
  default_branch: string;
  validation_mode: "ci_v1" | "protected_source";
}>;

export type ProtectedSourceBranch = Readonly<{
  defaultBranchSha: string;
  requiredApprovals: number;
  blockOnOutdatedBranch: boolean;
}>;

export type ProtectedSourcePullRequest = Readonly<{
  baseSha: string;
  headSha: string;
  requiredApprovals: number;
  approvedCount: number;
}>;

const issuedPolicies = new WeakSet<object>();

const mergeError = (code: string, message: string) => new GiteaApiError(409, code, message);

const parseUniqueJson = (raw: string): unknown => {
  let offset = 0;
  const whitespace = () => {
    while (/\s/.test(raw[offset] ?? "")) offset += 1;
  };
  const parseString = (): string => {
    const start = offset;
    if (raw[offset] !== '"') throw new Error("invalid JSON string");
    offset += 1;
    while (offset < raw.length) {
      const char = raw[offset++];
      if (char === '"') return JSON.parse(raw.slice(start, offset)) as string;
      if (char === "\\") {
        if (offset >= raw.length) throw new Error("invalid JSON escape");
        offset += 1;
      } else if (char.charCodeAt(0) < 0x20) {
        throw new Error("invalid JSON string character");
      }
    }
    throw new Error("unterminated JSON string");
  };
  const parseValue = (depth = 0): void => {
    whitespace();
    const char = raw[offset];
    if (char === "{") {
      if (depth >= MAX_JSON_DEPTH) throw new Error("JSON nesting is too deep");
      offset += 1;
      whitespace();
      const keys = new Set<string>();
      if (raw[offset] === "}") {
        offset += 1;
        return;
      }
      while (true) {
        whitespace();
        const key = parseString();
        if (keys.has(key)) throw new Error("duplicate JSON key");
        keys.add(key);
        whitespace();
        if (raw[offset++] !== ":") throw new Error("invalid JSON object");
        parseValue(depth + 1);
        whitespace();
        const separator = raw[offset++];
        if (separator === "}") return;
        if (separator !== ",") throw new Error("invalid JSON object");
      }
    }
    if (char === "[") {
      if (depth >= MAX_JSON_DEPTH) throw new Error("JSON nesting is too deep");
      offset += 1;
      whitespace();
      if (raw[offset] === "]") {
        offset += 1;
        return;
      }
      while (true) {
        parseValue(depth + 1);
        whitespace();
        const separator = raw[offset++];
        if (separator === "]") return;
        if (separator !== ",") throw new Error("invalid JSON array");
      }
    }
    if (char === '"') {
      parseString();
      return;
    }
    const rest = raw.slice(offset);
    const primitive = /^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)/.exec(rest)?.[0];
    if (!primitive) throw new Error("invalid JSON value");
    offset += primitive.length;
  };

  parseValue();
  whitespace();
  if (offset !== raw.length) throw new Error("trailing JSON data");
  return JSON.parse(raw) as unknown;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const validBranch = (value: string): boolean =>
  DEFAULT_BRANCH.test(value)
  && !value.includes("..")
  && !value.includes("//")
  && !value.endsWith("/")
  && !value.endsWith(".")
  && value.split("/").every((part) => !part.startsWith(".") && !part.endsWith(".lock"));

export const parseGiteaMergePolicies = (raw: string): readonly GiteaMergePolicyConfig[] => {
  try {
    if (typeof raw !== "string" || Buffer.byteLength(raw, "utf8") > MAX_BYTES) throw new Error("too large");
    const value = parseUniqueJson(raw);
    if (!Array.isArray(value) || value.length > MAX_POLICIES) throw new Error("invalid policy list");
    const policies = value.map((item): GiteaMergePolicyConfig => {
      if (!isRecord(item)) throw new Error("invalid policy row");
      const keys = Object.keys(item).sort();
      if (keys.join(",") !== "default_branch,name,owner,repository_id,validation_mode") {
        throw new Error("invalid policy fields");
      }
      const { owner, name, repository_id, default_branch, validation_mode } = item;
      if (
        typeof owner !== "string" || !OWNER_OR_NAME.test(owner)
        || typeof name !== "string" || !OWNER_OR_NAME.test(name)
        || typeof repository_id !== "number" || !Number.isSafeInteger(repository_id) || repository_id <= 0
        || typeof default_branch !== "string" || !validBranch(default_branch)
        || (validation_mode !== "ci_v1" && validation_mode !== "protected_source")
      ) throw new Error("invalid policy value");
      return Object.freeze({ owner, name, repository_id, default_branch, validation_mode });
    });
    const identities = new Set<string>();
    const repositoryIds = new Set<number>();
    for (const policy of policies) {
      const identity = `${policy.owner}/${policy.name}`.toLocaleLowerCase("en-US");
      if (identities.has(identity) || repositoryIds.has(policy.repository_id)) throw new Error("duplicate policy identity");
      identities.add(identity);
      repositoryIds.add(policy.repository_id);
    }
    return Object.freeze(policies);
  } catch {
    throw new Error("PROJECTBRAIN_GITEA_MERGE_POLICIES_JSON is invalid");
  }
};

const sameName = (left: unknown, right: string): boolean =>
  typeof left === "string" && left.toLocaleLowerCase("en-US") === right.toLocaleLowerCase("en-US");

const policyOwner = (policy: GiteaMergePolicyConfig | DeliveryMergePolicy): string =>
  "owner" in policy ? policy.owner ?? "" : "";
const policyName = (policy: GiteaMergePolicyConfig | DeliveryMergePolicy): string =>
  "name" in policy ? policy.name ?? "" : "";
const policyRepositoryId = (policy: GiteaMergePolicyConfig | DeliveryMergePolicy): number | undefined =>
  "repository_id" in policy ? policy.repository_id : policy.repositoryId;
const policyDefaultBranch = (policy: GiteaMergePolicyConfig | DeliveryMergePolicy): string =>
  "default_branch" in policy ? policy.default_branch : policy.defaultBranch ?? "";

const linkMatches = (link: LinkedRepository, policy: GiteaMergePolicyConfig | DeliveryMergePolicy): boolean =>
  sameName(link.owner, policyOwner(policy))
  && sameName(link.repository, policyName(policy))
  && sameName(link.fullName, `${policyOwner(policy)}/${policyName(policy)}`)
  && link.defaultBranch === policyDefaultBranch(policy);

const metadataMatches = (metadata: GiteaRepository, policy: GiteaMergePolicyConfig | DeliveryMergePolicy): boolean =>
  typePolicyId(metadata.id)
  && metadata.id === policyRepositoryId(policy)
  && sameName(metadata.full_name, `${policyOwner(policy)}/${policyName(policy)}`)
  && sameName(metadata.name, policyName(policy))
  && sameName(metadata.owner?.login, policyOwner(policy))
  && metadata.default_branch === policyDefaultBranch(policy);

const typePolicyId = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;

const metadataFor = async (
  client: GiteaClient,
  link: LinkedRepository,
  policy: GiteaMergePolicyConfig | DeliveryMergePolicy,
): Promise<GiteaRepository> => {
  if (!linkMatches(link, policy)) throw mergeError("GITEA_MERGE_POLICY_MISMATCH", "linked repository does not match operator policy");
  let metadata: GiteaRepository;
  try {
    metadata = await client.getRepository(policyOwner(policy), policyName(policy));
  } catch {
    throw mergeError("GITEA_MERGE_POLICY_MISMATCH", "live repository identity could not be verified");
  }
  if (!metadataMatches(metadata, policy)) throw mergeError("GITEA_MERGE_POLICY_MISMATCH", "live repository identity does not match operator policy");
  return metadata;
};

const configFromEnv = (env: AppEnv): readonly GiteaMergePolicyConfig[] =>
  parseGiteaMergePolicies(env.PROJECTBRAIN_GITEA_MERGE_POLICIES_JSON ?? "[]");

export const resolveDeliveryMergePolicy = async (
  env: AppEnv,
  client: GiteaClient,
  link: LinkedRepository,
): Promise<DeliveryMergePolicy> => {
  const policies = configFromEnv(env);
  const matches = policies.filter((row) => sameName(row.owner, link.owner) && sameName(row.name, link.repository));
  if (matches.length === 0) {
    const fallback = Object.freeze({ validationMode: "ci_v1" as const });
    issuedPolicies.add(fallback);
    return fallback;
  }
  const configured = matches[0]!;
  const liveMetadata = await metadataFor(client, link, configured);
  if (link.id.trim() === "" || !sameName(liveMetadata.full_name, link.fullName)) {
    throw mergeError("GITEA_MERGE_POLICY_MISMATCH", "linked repository identity is invalid");
  }
  const policyBody = {
    owner: configured.owner,
    name: configured.name,
    repository_id: configured.repository_id,
    default_branch: configured.default_branch,
    validation_mode: configured.validation_mode,
  };
  const resolved: DeliveryMergePolicy = Object.freeze({
    validationMode: configured.validation_mode,
    repositoryId: configured.repository_id,
    policySha256: createHash("sha256").update(JSON.stringify(policyBody)).digest("hex"),
    owner: configured.owner,
    name: configured.name,
    defaultBranch: configured.default_branch,
  });
  issuedPolicies.add(resolved);
  return resolved;
};

type ResolvedProtectedPolicy = DeliveryMergePolicy & Required<Pick<DeliveryMergePolicy, "repositoryId" | "policySha256" | "owner" | "name" | "defaultBranch">>;

function requireProtectedPolicy(policy: DeliveryMergePolicy): asserts policy is ResolvedProtectedPolicy {
  if (!issuedPolicies.has(policy) || policy.validationMode !== "protected_source" || !policy.repositoryId || !policy.policySha256 || !policy.owner || !policy.name || !policy.defaultBranch) {
    throw mergeError("GITEA_MERGE_POLICY_REQUIRED", "a resolved protected-source policy is required");
  }
}

const protectionFor = async (
  client: GiteaClient,
  link: LinkedRepository,
  policy: DeliveryMergePolicy,
): Promise<{ protection: GiteaBranchProtection; branch: Awaited<ReturnType<GiteaClient["getBranch"]>> }> => {
  requireProtectedPolicy(policy);
  await metadataFor(client, link, policy);
  let protection: GiteaBranchProtection;
  try {
    protection = await client.getBranchProtection(link.owner, link.repository, policy.defaultBranch);
  } catch {
    throw mergeError("GITEA_PROTECTION_DRIFT", "protected-source branch protection could not be verified");
  }
  if (
    protection.branch_name !== policy.defaultBranch
    || protection.enable_push !== false
    || protection.enable_force_push !== false
    || protection.enable_status_check !== false
    || (protection.status_check_contexts !== null
      && (!Array.isArray(protection.status_check_contexts) || protection.status_check_contexts.length !== 0))
    || protection.enable_push_whitelist !== false
    || protection.enable_force_push_allowlist !== false
    || protection.enable_bypass_allowlist !== false
    || typeof protection.required_approvals !== "number"
    || !Number.isSafeInteger(protection.required_approvals)
    || protection.required_approvals < 0
    || protection.required_approvals > 100
    || typeof protection.block_on_outdated_branch !== "boolean"
  ) throw mergeError("GITEA_PROTECTION_DRIFT", "protected-source branch protection does not match policy");

  let branch;
  try {
    branch = await client.getBranch(link.owner, link.repository, policy.defaultBranch);
  } catch {
    throw mergeError("GITEA_PROTECTION_DRIFT", "protected default branch could not be verified");
  }
  if (branch.name !== policy.defaultBranch || branch.protected !== true || !SHA.test(branch.commit.id)) {
    throw mergeError("GITEA_PROTECTION_DRIFT", "default branch is not protected as configured");
  }
  return { protection, branch };
};

export const assertProtectedSourceBranch = async (
  client: GiteaClient,
  link: LinkedRepository,
  policy: DeliveryMergePolicy,
): Promise<ProtectedSourceBranch> => {
  const { protection, branch } = await protectionFor(client, link, policy);
  return Object.freeze({
    defaultBranchSha: branch.commit.id,
    requiredApprovals: protection.required_approvals!,
    blockOnOutdatedBranch: protection.block_on_outdated_branch!,
  });
};

const currentReviewApprovals = (reviews: readonly GiteaPullRequestReview[], headSha: string): number => {
  if (!Array.isArray(reviews) || reviews.length > 500) throw mergeError("GITEA_REVIEW_TRUNCATED", "review history exceeds the bounded verification window");
  const seenIds = new Set<number>();
  const validated = reviews.map((review) => {
    const submittedAt = typeof review?.submitted_at === "string"
      && review.submitted_at.length <= 64
      && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/.test(review.submitted_at)
      ? Date.parse(review.submitted_at)
      : Number.NaN;
    const id = review?.id;
    const login = review?.user?.login;
    if (!Number.isSafeInteger(id) || id <= 0 || seenIds.has(id)
      || typeof login !== "string" || login.length > 120 || !/^[A-Za-z0-9_.-]+$/.test(login)
      || typeof review.state !== "string" || !REVIEW_STATES.has(review.state.toUpperCase())
      || typeof review.commit_id !== "string" || !SHA.test(review.commit_id)
      || !Number.isFinite(submittedAt)) {
      throw mergeError("GITEA_REVIEW_INVALID", "review history is invalid");
    }
    seenIds.add(id);
    return { review, submittedAt };
  });
  const ordered = validated.sort((left, right) => left.submittedAt - right.submittedAt || left.review.id - right.review.id);
  const latest = new Map<string, GiteaPullRequestReview>();
  for (const { review } of ordered) {
    latest.set(review.user.login.toLocaleLowerCase("en-US"), review);
  }
  const currentReviews = [...latest.values()];
  if (currentReviews.some((review) => ["REQUEST_CHANGES", "REJECTED"].includes(review.state.toUpperCase()))) {
    throw mergeError("GITEA_BLOCKING_REVIEW", "a reviewer has an outstanding change request");
  }
  return currentReviews.filter((review) => review.state.toUpperCase() === "APPROVED" && review.commit_id === headSha).length;
};

export const assertProtectedSourcePullRequest = async (
  client: GiteaClient,
  link: LinkedRepository,
  number: number,
  expectedHeadSha: string,
  policy: DeliveryMergePolicy,
  expectedBranch: string,
): Promise<ProtectedSourcePullRequest> => {
  const { protection } = await protectionFor(client, link, policy);
  if (!Number.isSafeInteger(number) || number < 1 || !SHA.test(expectedHeadSha)
      || typeof expectedBranch !== "string" || !validBranch(expectedBranch) || expectedBranch === policy.defaultBranch) {
    throw mergeError("GITEA_TARGET_INVALID", "pull request identity is invalid");
  }
  const pull = await client.getPullRequest(link.owner, link.repository, number);
  const head = pull.head;
  const base = pull.base;
  if (
    pull.number !== number
    || pull.state !== "open"
    || pull.merged !== false
    || pull.draft !== false
    || pull.mergeable !== true
    || head.ref !== expectedBranch
    || head.sha !== expectedHeadSha
    || base.ref !== policy.defaultBranch
    || !SHA.test(base.sha)
  ) throw mergeError("GITEA_PULL_REQUEST_NOT_READY", "pull request is not current, open, and mergeable");

  const currentBase = await client.getBranch(link.owner, link.repository, policy.defaultBranch!);
  const currentBaseSha = currentBase.commit.id;
  if (currentBase.name !== policy.defaultBranch || currentBase.protected !== true || !SHA.test(currentBaseSha) || currentBaseSha !== base.sha) {
    throw mergeError("GITEA_BASE_CHANGED", "protected default branch changed; refresh the pull request");
  }
  if (protection.block_on_outdated_branch) {
    const comparison = await client.compareCommits(link.owner, link.repository, expectedHeadSha, currentBaseSha);
    if (!Number.isSafeInteger(comparison.total_commits) || comparison.total_commits < 0) {
      throw mergeError("GITEA_COMPARE_INVALID", "pull request ancestry could not be verified");
    }
    if (comparison.total_commits > 0) throw mergeError("GITEA_BRANCH_OUTDATED", "pull request branch is behind the protected default branch");
  }
  const reviews = await client.listPullRequestReviews(link.owner, link.repository, number);
  const approvedCount = currentReviewApprovals(reviews, expectedHeadSha);
  if (approvedCount < protection.required_approvals!) {
    throw mergeError("GITEA_APPROVAL_REQUIRED", "required approvals are missing on the current pull request head");
  }
  return Object.freeze({ baseSha: currentBaseSha, headSha: expectedHeadSha, requiredApprovals: protection.required_approvals!, approvedCount });
};
