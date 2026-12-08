import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import type { AppEnv } from "../config/env.js";
import { contextPackFixtures } from "../fixtures/contextPackFixtures.js";
import { findProject } from "../fixtures/projectFixtures.js";
import {
  createBlueprintNodeRunPreviewDto,
  createBlueprintPlanDto,
  type BlueprintDepthDto,
} from "../services/blueprintEngine.js";
import {
  createAndPersistBlueprintPlan,
  getBlueprintImpactReport,
  getBlueprintPlanById,
  getBlueprintRepoExportBundle,
  getLatestBlueprintPlan,
  regenerateBlueprintNode,
  regenerateStaleBlueprintNodes,
  runBlueprintNode,
} from "../repositories/blueprintsRepository.js";
import { successEnvelope, errorEnvelope } from "../utils/envelope.js";
import { createBlueprintRepoExportBundleDto, createBlueprintRepoExportZipBufferDto } from "../services/blueprintEngine.js";

const depthSchema = z.enum(["auto", "light", "standard", "deep", "full"]).default("auto");
const planBodySchema = z.object({ depth: depthSchema.optional(), persist: z.boolean().optional() }).optional();
const nodeRunBodySchema = z.object({
  createDocumentation: z.boolean().default(true),
  sendToReview: z.boolean().default(true),
}).optional();
const exportQuerySchema = z.object({ includeDrafts: z.coerce.boolean().default(false) });
const regenerateBodySchema = z.object({ limit: z.number().int().positive().max(50).optional(), createDocumentation: z.boolean().default(true), sendToReview: z.boolean().default(true) }).optional();

type BlueprintRouteOptions = { dataSource?: AppEnv["PROJECTBRAIN_DATA_SOURCE"] };

const requestId = (request: FastifyRequest) => request.id;
const toDepth = (depth?: "auto" | BlueprintDepthDto): BlueprintDepthDto | undefined => depth === "auto" || !depth ? undefined : depth;

const notFound = (reply: FastifyReply, request: FastifyRequest, message: string) =>
  reply.status(404).send(errorEnvelope("BLUEPRINT_NOT_FOUND", message, requestId(request)));

export const registerBlueprintRoutes = async (app: FastifyInstance, options: BlueprintRouteOptions = {}) => {
  const dataSource = options.dataSource ?? "fixture";

  app.get<{ Params: { projectId: string } }>("/api/projects/:projectId/blueprints/latest", async (request, reply) => {
    if (dataSource !== "database") {
      const project = findProject(request.params.projectId);
      if (!project) return notFound(reply, request, `Project '${request.params.projectId}' was not found.`);
      const plan = createBlueprintPlanDto(project, contextPackFixtures, undefined);
      return successEnvelope(plan, requestId(request));
    }

    const latest = await getLatestBlueprintPlan(request.params.projectId);
    if (!latest) return notFound(reply, request, `No persisted blueprint plan was found for project '${request.params.projectId}'.`);
    return successEnvelope(latest, requestId(request));
  });

  app.get<{ Params: { projectId: string; graphId: string } }>("/api/projects/:projectId/blueprints/:graphId", async (request, reply) => {
    if (dataSource !== "database") {
      const project = findProject(request.params.projectId);
      if (!project) return notFound(reply, request, `Project '${request.params.projectId}' was not found.`);
      const plan = createBlueprintPlanDto(project, contextPackFixtures, undefined);
      if (plan.id !== request.params.graphId) return notFound(reply, request, `Blueprint '${request.params.graphId}' was not found in fixture mode.`);
      return successEnvelope(plan, requestId(request));
    }

    const plan = await getBlueprintPlanById(request.params.projectId, request.params.graphId);
    if (!plan) return notFound(reply, request, `Blueprint '${request.params.graphId}' was not found.`);
    return successEnvelope(plan, requestId(request));
  });

  app.post<{
    Params: { projectId: string };
    Body: { depth?: BlueprintDepthDto | "auto"; persist?: boolean };
  }>("/api/projects/:projectId/blueprints/plan", async (request, reply) => {
    const parsed = planBodySchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send(errorEnvelope("BLUEPRINT_VALIDATION_FAILED", "Invalid blueprint plan request.", requestId(request)));
    const requestedDepth = toDepth(parsed.data?.depth);

    if (dataSource === "database" && parsed.data?.persist !== false) {
      const plan = await createAndPersistBlueprintPlan(request.params.projectId, requestedDepth);
      if (!plan) return notFound(reply, request, `Project '${request.params.projectId}' was not found.`);
      return reply.status(201).send(successEnvelope(plan, requestId(request)));
    }

    const project = findProject(request.params.projectId);
    if (!project) {
      return reply.status(404).send(errorEnvelope("PROJECT_NOT_FOUND", `Project '${request.params.projectId}' was not found.`, requestId(request)));
    }

    const plan = createBlueprintPlanDto(project, contextPackFixtures, requestedDepth);
    return successEnvelope(plan, requestId(request));
  });


  app.get<{
    Params: { projectId: string; graphId: string };
    Querystring: { includeDrafts?: boolean };
  }>("/api/projects/:projectId/blueprints/:graphId/export", async (request, reply) => {
    const parsed = exportQuerySchema.safeParse(request.query);
    if (!parsed.success) return reply.status(400).send(errorEnvelope("BLUEPRINT_EXPORT_VALIDATION_FAILED", "Invalid blueprint export request.", requestId(request)));

    if (dataSource !== "database") {
      const project = findProject(request.params.projectId);
      if (!project) return notFound(reply, request, `Project '${request.params.projectId}' was not found.`);
      const plan = createBlueprintPlanDto(project, contextPackFixtures, undefined);
      if (plan.id !== request.params.graphId) return notFound(reply, request, `Blueprint '${request.params.graphId}' was not found in fixture mode.`);
      const { createBlueprintRepoExportBundleDto } = await import("../services/blueprintEngine.js");
      return successEnvelope(createBlueprintRepoExportBundleDto(plan, { includeDrafts: parsed.data.includeDrafts }), requestId(request));
    }

    const bundle = await getBlueprintRepoExportBundle(request.params.projectId, request.params.graphId, { includeDrafts: parsed.data.includeDrafts });
    if (!bundle) return notFound(reply, request, `Blueprint export '${request.params.graphId}' could not be prepared.`);
    return successEnvelope(bundle, requestId(request));
  });



  app.get<{
    Params: { projectId: string; graphId: string };
    Querystring: { includeDrafts?: boolean };
  }>("/api/projects/:projectId/blueprints/:graphId/export.zip", async (request, reply) => {
    const parsed = exportQuerySchema.safeParse(request.query);
    if (!parsed.success) return reply.status(400).send(errorEnvelope("BLUEPRINT_EXPORT_VALIDATION_FAILED", "Invalid blueprint zip export request.", requestId(request)));

    let bundle: ReturnType<typeof createBlueprintRepoExportBundleDto> | undefined;
    if (dataSource !== "database") {
      const project = findProject(request.params.projectId);
      if (!project) return notFound(reply, request, `Project '${request.params.projectId}' was not found.`);
      const plan = createBlueprintPlanDto(project, contextPackFixtures, undefined);
      if (plan.id !== request.params.graphId) return notFound(reply, request, `Blueprint '${request.params.graphId}' was not found in fixture mode.`);
      bundle = createBlueprintRepoExportBundleDto(plan, { includeDrafts: parsed.data.includeDrafts });
    } else {
      bundle = await getBlueprintRepoExportBundle(request.params.projectId, request.params.graphId, { includeDrafts: parsed.data.includeDrafts });
    }
    if (!bundle) return notFound(reply, request, `Blueprint export '${request.params.graphId}' could not be prepared.`);

    const zipBuffer = createBlueprintRepoExportZipBufferDto(bundle);
    reply
      .header("Content-Type", "application/zip")
      .header("Content-Disposition", `attachment; filename="projectbrain-blueprint-${request.params.graphId}.zip"`)
      .header("Content-Length", zipBuffer.length)
      .send(zipBuffer);
  });


  app.post<{
    Params: { projectId: string; graphId: string; nodeId: string };
    Body: { createDocumentation?: boolean; sendToReview?: boolean };
  }>("/api/projects/:projectId/blueprints/:graphId/nodes/:nodeId/regenerate", async (request, reply) => {
    const parsed = nodeRunBodySchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send(errorEnvelope("BLUEPRINT_NODE_REGENERATION_VALIDATION_FAILED", "Invalid blueprint node regeneration request.", requestId(request)));

    if (dataSource !== "database") {
      const project = findProject(request.params.projectId);
      if (!project) return notFound(reply, request, `Project '${request.params.projectId}' was not found.`);
      const plan = createBlueprintPlanDto(project, contextPackFixtures, undefined);
      const node = plan.nodes.find((candidate) => candidate.id === request.params.nodeId);
      if (!node) return notFound(reply, request, `Blueprint node '${request.params.nodeId}' was not found.`);
      return successEnvelope({ graphId: plan.id, nodeId: node.id, previousStatus: node.status, run: createBlueprintNodeRunPreviewDto(plan, node), message: "Local preview generated; database mode is required to persist regeneration." }, requestId(request));
    }

    const result = await regenerateBlueprintNode(request.params.projectId, request.params.graphId, request.params.nodeId, parsed.data ?? {});
    if (!result) return notFound(reply, request, `Blueprint node '${request.params.nodeId}' could not be regenerated.`);
    return reply.status(201).send(successEnvelope(result, requestId(request)));
  });

  app.post<{
    Params: { projectId: string; graphId: string };
    Body: { limit?: number; createDocumentation?: boolean; sendToReview?: boolean };
  }>("/api/projects/:projectId/blueprints/:graphId/regenerate-stale", async (request, reply) => {
    const parsed = regenerateBodySchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send(errorEnvelope("BLUEPRINT_REGENERATION_VALIDATION_FAILED", "Invalid blueprint stale regeneration request.", requestId(request)));

    if (dataSource !== "database") {
      return reply.status(409).send(errorEnvelope("BLUEPRINT_REGENERATION_REQUIRES_DATABASE", "Selective stale-node regeneration requires database mode so generated drafts can be review-gated.", requestId(request)));
    }

    const result = await regenerateStaleBlueprintNodes(request.params.projectId, request.params.graphId, parsed.data ?? {});
    if (!result) return notFound(reply, request, `Blueprint '${request.params.graphId}' was not found.`);
    return successEnvelope(result, requestId(request));
  });

  app.get<{ Params: { projectId: string; graphId: string; nodeId: string } }>("/api/projects/:projectId/blueprints/:graphId/nodes/:nodeId/impact", async (request, reply) => {
    if (dataSource !== "database") {
      const project = findProject(request.params.projectId);
      if (!project) return notFound(reply, request, `Project '${request.params.projectId}' was not found.`);
      const plan = createBlueprintPlanDto(project, contextPackFixtures, undefined);
      const { createBlueprintImpactReportDto } = await import("../services/blueprintEngine.js");
      const report = createBlueprintImpactReportDto(plan, request.params.nodeId);
      return successEnvelope(report, requestId(request));
    }
    const report = await getBlueprintImpactReport(request.params.projectId, request.params.graphId, request.params.nodeId);
    if (!report) return notFound(reply, request, `Blueprint impact report for '${request.params.nodeId}' could not be prepared.`);
    return successEnvelope(report, requestId(request));
  });

  app.post<{
    Params: { projectId: string; graphId: string; nodeId: string };
    Body: { createDocumentation?: boolean; sendToReview?: boolean };
  }>("/api/projects/:projectId/blueprints/:graphId/nodes/:nodeId/runs", async (request, reply) => {
    const parsed = nodeRunBodySchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send(errorEnvelope("BLUEPRINT_RUN_VALIDATION_FAILED", "Invalid blueprint node run request.", requestId(request)));

    if (dataSource !== "database") {
      const project = findProject(request.params.projectId);
      if (!project) return notFound(reply, request, `Project '${request.params.projectId}' was not found.`);
      const plan = createBlueprintPlanDto(project, contextPackFixtures, undefined);
      const node = plan.nodes.find((candidate) => candidate.id === request.params.nodeId);
      if (!node) return notFound(reply, request, `Blueprint node '${request.params.nodeId}' was not found.`);
      return successEnvelope(createBlueprintNodeRunPreviewDto(plan, node), requestId(request));
    }

    const run = await runBlueprintNode(request.params.projectId, request.params.graphId, request.params.nodeId, parsed.data ?? {});
    if (!run) return notFound(reply, request, `Blueprint node '${request.params.nodeId}' could not be run.`);
    return reply.status(201).send(successEnvelope(run, requestId(request)));
  });
};
