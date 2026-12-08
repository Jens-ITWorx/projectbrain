import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { AppEnv } from "../config/env.js";
import { assertChatGptBranch, assertSuccessfulActionRuns, exactHeadActionRuns, successfulFullActionRun } from "../integrations/gitea/policy.js";
import type { GiteaClient } from "../integrations/gitea/client.js";
import { canSyncFeatureDeliveryValidation, getFeatureDelivery, recordFeatureDeliveryActionValidation, recordFeatureDeliveryProgress } from "../repositories/featureDeliveryRepository.js";
import { resolveDeliveryMergePolicy } from "../integrations/gitea/mergePolicy.js";
import { asResult } from "./resultHelpers.js";
import { withAudit } from "./audit.js";

export const registerFeatureValidationTools = (server: McpServer, env: AppEnv, client: GiteaClient, actor: string) => {
  server.registerTool("record_feature_validation", {
    title: "Record reported feature validation", description: "Store client-reported local checks against the server-observed current branch head. These are never represented as server-executed tests. Exact operator repository policy determines whether native protected-source review or CI verification applies; callers cannot select or override that policy.",
    inputSchema: { project_id: z.string().min(1), delivery_id: z.string().min(1), results: z.array(z.object({ command: z.string().min(1).max(500), status: z.enum(["passed", "failed", "not_run"]), summary: z.string().max(2000).optional() })).min(1).max(30), note: z.string().max(4000).optional(), ready_for_review: z.boolean().default(false) },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async ({ project_id, delivery_id, results, note, ready_for_review }) => withAudit({ actor, tool: "record_feature_validation", projectId: project_id, deliveryId: delivery_id }, async (link) => {
    const delivery = await getFeatureDelivery(project_id, delivery_id);
    if (!delivery.spec.branch || delivery.approvalState !== "approved") throw new Error("FEATURE_DELIVERY_PROGRESS_FORBIDDEN");
    if (new Set(results.map((result) => result.command)).size !== results.length) throw new Error("FEATURE_DELIVERY_DUPLICATE_CHECK");
    const branch = assertChatGptBranch(delivery.spec.branch, link!.defaultBranch);
    const head = await client.getBranch(link!.owner, link!.repository, branch);
    const updated = await recordFeatureDeliveryProgress(project_id, delivery_id, { validationResults: results, note, readyForReview: ready_for_review, headSha: head.commit.id }, actor);
    return asResult(updated, "Client-reported local validation recorded against observed head; no execution attested");
  }));

  server.registerTool("get_feature_validation_runs", {
    title: "Get feature validation runs", description: "Inspect the trusted repository validation policy. CI repositories return exact-head Gitea Actions runs; protected-source repositories return policy and local-check/native-review guidance without contacting Actions or inventing a successful run.",
    inputSchema: { project_id: z.string().min(1), delivery_id: z.string().min(1) },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async ({ project_id, delivery_id }) => withAudit({ actor, tool: "get_feature_validation_runs", projectId: project_id, deliveryId: delivery_id }, async (link) => {
    const delivery = await getFeatureDelivery(project_id, delivery_id);
    if (!delivery.spec.branch) throw new Error("FEATURE_DELIVERY_NOT_STARTED");
    const branch = assertChatGptBranch(delivery.spec.branch, link!.defaultBranch);
    const head = await client.getBranch(link!.owner, link!.repository, branch);
    const validationPolicy = await resolveDeliveryMergePolicy(env, client, link!);
    if (validationPolicy.validationMode === "protected_source") return asResult({ validationPolicy, branch, headSha: head.commit.id, runs: [], successful: null, validationWorkflowRequired: false, delivery }, "Protected-source policy: record local checks, then use normal native PR review; no Actions evidence is required or manufactured");
    const response = await client.listActionRuns(link!.owner, link!.repository, { branch, headSha: head.commit.id, limit: 30 });
    const runs = exactHeadActionRuns(response.workflow_runs, branch, head.commit.id);
    let successful = true;
    try { assertSuccessfulActionRuns(runs, branch, head.commit.id); } catch { successful = false; }
    return asResult({ branch, headSha: head.commit.id, runs, successful }, "Feature validation runs");
  }));

  server.registerTool("sync_feature_validation", {
    title: "Inspect feature validation policy", description: "Inspect the trusted repository validation policy. Protected-source repositories return policy and reported-check guidance without contacting Actions or inventing a successful run. CI repositories retain exact-head verified Actions synchronization.",
    inputSchema: { project_id: z.string().min(1), delivery_id: z.string().min(1) },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async ({ project_id, delivery_id }) => withAudit({ actor, tool: "sync_feature_validation", projectId: project_id, deliveryId: delivery_id }, async (link) => {
    const delivery = await getFeatureDelivery(project_id, delivery_id);
    if (!delivery.spec.branch || delivery.approvalState !== "approved" || !canSyncFeatureDeliveryValidation(delivery.spec.status)) throw new Error("FEATURE_DELIVERY_PROGRESS_FORBIDDEN");
    const branch = assertChatGptBranch(delivery.spec.branch, link!.defaultBranch);
    const head = await client.getBranch(link!.owner, link!.repository, branch);
    const validationPolicy = await resolveDeliveryMergePolicy(env, client, link!);
    if (validationPolicy.validationMode === "protected_source") return asResult({ validationPolicy, branch, headSha: head.commit.id, runs: [], successful: null, validationWorkflowRequired: false, delivery }, "Protected-source policy: record local checks, then use normal native PR review; no Actions evidence is required or manufactured");
    const response = await client.listActionRuns(link!.owner, link!.repository, { branch, headSha: head.commit.id, limit: 30 });
    assertSuccessfulActionRuns(response.workflow_runs, branch, head.commit.id);
    const run = successfulFullActionRun(response.workflow_runs, branch, head.commit.id);
    const evidence = { provider: "gitea_actions" as const, runId: run.id, runNumber: run.run_number, url: run.html_url, workflowPath: run.path, headSha: run.head_sha, conclusion: "success" as const, verifiedAt: new Date().toISOString() };
    return asResult({ run, delivery: await recordFeatureDeliveryActionValidation(project_id, delivery_id, evidence, actor) }, "Gitea Actions validation verified and persisted");
  }, true));
};
