import type { FastifyInstance } from "fastify";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import type { AppEnv } from "../config/env.js";
import { createProjectBrainMcpServer } from "../mcp/autonomyServer.js";
import { registerPortfolioMcpTools } from "../mcp/portfolioTools.js";
import { verifyMcpAccessToken } from "../security/mcpOAuth.js";
import { prisma } from "../db/prisma.js";
import { isMcpHubServiceToken, mcpHubActor } from "../security/mcpServiceAuth.js";
import { augmentProjectBrainInitialize, handleProjectBrainSkillMethod } from "../mcp/skills.js";

const bearer = (value: string | undefined) => value?.match(/^Bearer\s+(.+)$/i)?.[1];

export const registerMcpRoutes = async (app: FastifyInstance, options: { env: AppEnv }) => {
  const { env } = options;
  app.route({ method: ["GET", "POST", "DELETE"], url: "/mcp", config: { rateLimit: { max: env.PROJECTBRAIN_MCP_RATE_LIMIT_PER_MINUTE, timeWindow: "1 minute" } }, handler: async (request, reply) => {
    if (!env.PROJECTBRAIN_MCP_ENABLED || !env.PROJECTBRAIN_PUBLIC_URL) return reply.status(404).send({ error: "MCP_DISABLED" });
    const token = bearer(request.headers.authorization);
    const serviceAuthenticated = isMcpHubServiceToken(env.PROJECTBRAIN_HUB_SERVICE_TOKEN, token);
    let auth;
    if (!serviceAuthenticated) {
      try { auth = token ? verifyMcpAccessToken(env, token) : undefined; } catch { auth = undefined; }
    }
    if (!serviceAuthenticated && !auth) {
      const metadata = `${env.PROJECTBRAIN_PUBLIC_URL.replace(/\/$/, "")}/.well-known/oauth-protected-resource/mcp`;
      return reply.header("WWW-Authenticate", `Bearer resource_metadata="${metadata}"`).status(401).send({ error: "invalid_token", error_description: "A valid ProjectBrain MCP OAuth token is required" });
    }
    const user = auth ? await prisma.user.findUnique({ where: { username: auth.subject }, select: { credentialVersion: true, disabledAt: true, role: true } }) : undefined;
    if (auth && (!user || user.disabledAt || user.role !== "owner" || user.credentialVersion !== auth.credentialVersion)) {
      const metadata = `${env.PROJECTBRAIN_PUBLIC_URL.replace(/\/$/, "")}/.well-known/oauth-protected-resource/mcp`;
      return reply.header("WWW-Authenticate", `Bearer error="invalid_token", resource_metadata="${metadata}"`).status(401).send({ error: "invalid_token", error_description: "The ProjectBrain identity or credentials changed; authorize the connector again" });
    }

    const actor = serviceAuthenticated ? mcpHubActor(request.headers["x-itworx-client-id"]) : auth!.subject;
    const rpc = request.method === "POST" && request.body && typeof request.body === "object" && !Array.isArray(request.body)
      ? request.body as { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> }
      : undefined;
    if (rpc?.method) {
      try {
        const extensionResult = handleProjectBrainSkillMethod(rpc.method, rpc.params ?? {});
        if (extensionResult !== undefined) return reply.send({ jsonrpc: "2.0", id: rpc.id ?? null, result: extensionResult });
      } catch (error) {
        return reply.status(400).send({ jsonrpc: "2.0", id: rpc.id ?? null, error: { code: -32602, message: error instanceof Error ? error.message : "Invalid MCP Skills request" } });
      }
    }

    const target = new URL(request.url, env.PROJECTBRAIN_PUBLIC_URL);
    const headers = new Headers();
    for (const [key, value] of Object.entries(request.headers)) if (value !== undefined) headers.set(key, Array.isArray(value) ? value.join(", ") : String(value));
    const webRequest = new Request(target, { method: request.method, headers, ...(request.method === "POST" ? { body: JSON.stringify(request.body) } : {}) });
    const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true });
    const server = createProjectBrainMcpServer(env, actor);
    registerPortfolioMcpTools(server, env, actor);
    try {
      await server.connect(transport);
      const response = await transport.handleRequest(webRequest, { parsedBody: request.body, authInfo: {
        token: token!, clientId: serviceAuthenticated ? "itworx-mcp-hub" : auth!.clientId,
        scopes: serviceAuthenticated ? ["mcp:tools", "mcp:skills", "mcp:resources"] : auth!.scope.split(" "),
        expiresAt: serviceAuthenticated ? Math.floor(Date.now() / 1000) + 300 : auth!.exp,
      } });
      reply.status(response.status);
      response.headers.forEach((value, key) => { if (!["content-length", "transfer-encoding", "content-encoding"].includes(key.toLowerCase())) reply.header(key, value); });
      let bytes = Buffer.from(await response.arrayBuffer());
      if (rpc?.method === "initialize" && response.headers.get("content-type")?.toLowerCase().includes("application/json")) {
        try { bytes = Buffer.from(JSON.stringify(augmentProjectBrainInitialize(JSON.parse(bytes.toString("utf8"))))); } catch { /* Preserve the valid upstream response. */ }
      }
      return reply.send(bytes);
    } finally {
      await transport.close().catch(() => undefined);
      await server.close().catch(() => undefined);
    }
  } });
};
