import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import type { AppEnv } from "../config/env.js";
import {
  findContextPack,
  generatePrompt,
} from "../fixtures/contextPackFixtures.js";
import {
  generatePromptFromContextPack as generateDatabasePrompt,
  getContextPackBySlugOrId as getDatabaseContextPackBySlugOrId,
  projectExists as databaseProjectExists,
} from "../repositories/contextPacksRepository.js";
import { findProject } from "../fixtures/projectFixtures.js";
import { getRequestId } from "../plugins/requestId.js";
import { errorEnvelope, successEnvelope } from "../utils/envelope.js";

const idSchema = z.string().min(1).regex(/^[a-z0-9-]+$/);

const projectParamsSchema = z.object({
  projectId: idSchema,
});

const targetToolSchema = z.enum([
  "codex",
  "claude",
  "gpt",
  "cursor",
  "gemini",
  "local_llm",
  "markdown",
  "json",
  "mcp",
]);

const personaSchema = z.enum([
  "developer",
  "architect",
  "qa",
  "ux",
  "security",
  "devops",
  "technical_writer",
  "product_owner",
]);

const generatePromptBodySchema = z.object({
  contextPackId: z.string().optional(),
  targetTool: targetToolSchema.default("codex"),
  persona: personaSchema.default("developer"),
  objective: z.string().optional(),
  expectedOutput: z.string().optional(),
});

const sendValidationError = (
  request: FastifyRequest,
  reply: FastifyReply,
  validation: z.ZodIssue[],
) =>
  reply.status(400).send(
    errorEnvelope(
      "VALIDATION_ERROR",
      "Request validation failed",
      getRequestId(request),
      validation.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
        code: issue.code,
      })),
    ),
  );

const parseParams = <TSchema extends z.ZodTypeAny>(
  schema: TSchema,
  request: FastifyRequest,
  reply: FastifyReply,
): z.output<TSchema> | undefined => {
  const parsed = schema.safeParse(request.params);

  if (!parsed.success) {
    sendValidationError(request, reply, parsed.error.issues);
    return undefined;
  }

  return parsed.data;
};

const sendProjectNotFound = (
  request: FastifyRequest,
  reply: FastifyReply,
  projectId: string,
) =>
  reply.status(404).send(
    errorEnvelope(
      "PROJECT_NOT_FOUND",
      `Project '${projectId}' was not found.`,
      getRequestId(request),
    ),
  );

const sendPromptGenerationFailed = (
  request: FastifyRequest,
  reply: FastifyReply,
  message: string,
) =>
  reply.status(400).send(
    errorEnvelope("PROMPT_GENERATION_FAILED", message, getRequestId(request)),
  );

type PromptRoutesOptions = {
  dataSource?: AppEnv["PROJECTBRAIN_DATA_SOURCE"];
};

export const registerPromptRoutes = async (
  app: FastifyInstance,
  options: PromptRoutesOptions = {},
) => {
  const useDatabase = options.dataSource === "database";

  app.post("/api/projects/:projectId/prompts/generate", async (request, reply) => {
    const params = parseParams(projectParamsSchema, request, reply);
    if (!params) return reply;

    const projectExists = useDatabase
      ? await databaseProjectExists(params.projectId)
      : Boolean(findProject(params.projectId));
    if (!projectExists) return sendProjectNotFound(request, reply, params.projectId);

    const parsedBody = generatePromptBodySchema.safeParse(request.body);
    if (!parsedBody.success) {
      return sendPromptGenerationFailed(
        request,
        reply,
        "Prompt generation request body is invalid.",
      );
    }

    if (!parsedBody.data.contextPackId?.trim()) {
      return reply.status(400).send(
        errorEnvelope(
          "ACTIVE_CONTEXT_PACK_REQUIRED",
          "contextPackId is required to generate a prompt.",
          getRequestId(request),
        ),
      );
    }

    const contextPack = useDatabase
      ? await getDatabaseContextPackBySlugOrId(params.projectId, parsedBody.data.contextPackId)
      : findContextPack(params.projectId, parsedBody.data.contextPackId);

    if (!contextPack) {
      return reply.status(404).send(
        errorEnvelope(
          "CONTEXT_PACK_NOT_FOUND",
          `Context pack '${parsedBody.data.contextPackId}' was not found.`,
          getRequestId(request),
        ),
      );
    }

    if (!parsedBody.data.objective?.trim()) {
      return sendPromptGenerationFailed(
        request,
        reply,
        "objective is required to generate a prompt.",
      );
    }

    const prompt = useDatabase
      ? await generateDatabasePrompt(params.projectId, {
          contextPackId: parsedBody.data.contextPackId,
          targetTool: parsedBody.data.targetTool,
          persona: parsedBody.data.persona,
          objective: parsedBody.data.objective,
          expectedOutput: parsedBody.data.expectedOutput,
        })
      : generatePrompt(params.projectId, {
          contextPackId: parsedBody.data.contextPackId,
          targetTool: parsedBody.data.targetTool,
          persona: parsedBody.data.persona,
          objective: parsedBody.data.objective,
          expectedOutput: parsedBody.data.expectedOutput,
        });

    if (!prompt) {
      return sendPromptGenerationFailed(
        request,
        reply,
        "Prompt generation failed for the selected context pack.",
      );
    }

    return reply.status(201).send(successEnvelope(prompt, getRequestId(request)));
  });
};
