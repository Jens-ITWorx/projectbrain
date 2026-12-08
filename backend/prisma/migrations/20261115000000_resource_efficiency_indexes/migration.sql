-- Resource efficiency: indexes for unscoped background queries and FK cascades.
-- Provisioning retry filters by action/status across projects (was a seq scan).
CREATE INDEX IF NOT EXISTS "ExternalOperation_action_status_createdAt_idx" ON "ExternalOperation"("action", "status", "createdAt");
-- Cascade deletes and dependents lookups by dependency node.
CREATE INDEX IF NOT EXISTS "WorkGraphDependency_dependsOnNodeId_idx" ON "WorkGraphDependency"("dependsOnNodeId");
-- Cascade deletes of work graph nodes.
CREATE INDEX IF NOT EXISTS "WorkGraphAuditEvent_nodeId_idx" ON "WorkGraphAuditEvent"("nodeId");
-- Global delivery status scans (portfolio, autonomy runtime).
CREATE INDEX IF NOT EXISTS "DeliveryPlan_status_updatedAt_idx" ON "DeliveryPlan"("status", "updatedAt");
