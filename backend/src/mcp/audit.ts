import { finishExternalOperation, markExternalOperationExecuting, prepareExternalOperation, recordMcpAudit, type LinkedRepository } from "../integrations/gitea/service.js";
import { getFeatureDelivery } from "../repositories/featureDeliveryRepository.js";
import { requireLink } from "./scopeGuards.js";
import { errorCode, operationRecovery, type ToolResult } from "./resultHelpers.js";
import { PartialExternalMutationError } from "./scopeGuards.js";

export const withAudit = async (
  input: { actor: string; tool: string; projectId?: string; branch?: string; repositoryId?: string; deliveryId?: string },
  operation: (link?: LinkedRepository) => Promise<ToolResult>,
  write = false,
): Promise<ToolResult> => {
  const started = Date.now();
  let link: LinkedRepository | undefined;
  let externalOperationId: string | undefined;
  let externalMutationReturned = false;
  let externalOperationFinished = false;
  try {
    const deliveryRepositoryId = input.projectId && input.deliveryId ? (await getFeatureDelivery(input.projectId, input.deliveryId)).spec.repositoryId : undefined;
    link = input.projectId ? await requireLink(input.projectId, write, input.repositoryId ?? deliveryRepositoryId) : undefined;
    if (write && link) {
      const prepared = await prepareExternalOperation({
        projectId: link.projectId, actor: input.actor, action: input.tool,
        target: { repository: link.fullName, branch: input.branch },
      });
      externalOperationId = prepared.operationId;
      await markExternalOperationExecuting(externalOperationId);
    }
    const result = await operation(link);
    externalMutationReturned = write;
    if (externalOperationId) {
      await finishExternalOperation(externalOperationId, { status: "succeeded" });
      externalOperationFinished = true;
    }
    const audit = recordMcpAudit({ operationId: externalOperationId, projectId: link?.projectId, actor: input.actor, toolName: input.tool, repository: link?.fullName, branch: input.branch, outcome: "succeeded", durationMs: Date.now() - started });
    if (write) await audit; else await audit.catch(() => undefined);
    return result;
  } catch (error) {
    if (error instanceof PartialExternalMutationError) externalMutationReturned = true;
    const code = errorCode(error);
    if (externalOperationId && !externalOperationFinished) await finishExternalOperation(externalOperationId, { status: externalMutationReturned ? "unknown" : "failed", errorCode: code }).catch(() => undefined);
    await recordMcpAudit({ operationId: externalOperationId, projectId: link?.projectId, actor: input.actor, toolName: input.tool, repository: link?.fullName, branch: input.branch, outcome: ["GITEA_REPOSITORY_READ_ONLY", "MCP_BRANCH_FORBIDDEN", "DEFAULT_BRANCH_WRITE_FORBIDDEN", "SENSITIVE_PATH_FORBIDDEN", "REPOSITORY_PATH_FORBIDDEN"].includes(code) ? "denied" : "failed", errorCode: code, durationMs: Date.now() - started }).catch(() => undefined);
    const recovery = ["FEATURE_DELIVERY_MERGE_RECEIPT_PERSISTENCE_FAILED", "FEATURE_DELIVERY_SOURCE_RECEIPT_MISSING", "FEATURE_DELIVERY_MERGE_UNCONFIRMED"].includes(code)
      ? { action: "manual_reconciliation", retryable: false, detail: "The merge may already exist in Gitea, but ProjectBrain has no trusted exact-head completion receipt. Inspect the existing PR and delivery, then have an authorized operator reconcile the exact repository, branch, base and head evidence. Do not retry the merge, delete the branch, or infer completion from webhook merge status." }
      : operationRecovery(code);
    return { content: [{ type: "text", text: `Operation failed: ${code}` }], structuredContent: { error: code, recovery }, isError: true };
  }
};
