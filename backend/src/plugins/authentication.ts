import type { FastifyInstance, FastifyRequest } from "fastify";
import type { AppEnv } from "../config/env.js";
import type { AuthUser } from "../security/authStore.js";
import { canAccessProject, resolveSession } from "../security/authStore.js";
import { errorEnvelope } from "../utils/envelope.js";
import { getRequestId } from "./requestId.js";

declare module "fastify" {
  interface FastifyRequest {
    authUser?: AuthUser;
    authCsrfToken?: string;
  }
}

export const SESSION_COOKIE = "projectbrain_session";
export const sessionCookieOptions = (env: AppEnv) => ({
  // OIDC returns through a cross-site top-level navigation. Lax keeps that
  // callback usable while the separate CSRF token still protects mutations.
  path: "/api", httpOnly: true, secure: env.NODE_ENV === "production", sameSite: "lax" as const,
  signed: true, maxAge: env.PROJECTBRAIN_SESSION_TTL_HOURS * 60 * 60,
});
const PUBLIC_PATHS = new Set(["/api/health", "/api/system/readiness", "/api/metrics", "/api/auth/login", "/api/auth/entra/config", "/api/auth/entra/start", "/api/auth/entra/callback", "/api/integrations/gitea/webhook", "/mcp", "/.well-known/oauth-authorization-server", "/.well-known/oauth-protected-resource", "/.well-known/oauth-protected-resource/mcp", "/oauth/register", "/oauth/authorize", "/oauth/token"]);
const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

const firstValue = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;

export const authenticationPlugin = async (app: FastifyInstance, env: AppEnv) => {
  app.decorateRequest("authUser", undefined);
  app.decorateRequest("authCsrfToken", undefined);
  app.addHook("onRequest", async (request, reply) => {
    const path = request.url.split("?")[0];
    if (request.method === "OPTIONS" || PUBLIC_PATHS.has(path)) return;
    const signedToken = request.cookies[SESSION_COOKIE];
    const unsigned = signedToken ? request.unsignCookie(signedToken) : undefined;
    const token = unsigned?.valid ? unsigned.value : undefined;
    const session = token ? await resolveSession(env, token) : undefined;
    if (!session) {
      return reply.status(401).send(errorEnvelope("AUTHENTICATION_REQUIRED", "Authentication required", getRequestId(request)));
    }
    // Renew both the server-side expiry and browser cookie while the user is active.
    reply.setCookie(SESSION_COOKIE, token!, sessionCookieOptions(env));
    request.authUser = session.user;
    request.authCsrfToken = session.csrfToken;
    if (MUTATING.has(request.method) && firstValue(request.headers["x-csrf-token"]) !== session.csrfToken) {
      return reply.status(403).send(errorEnvelope("CSRF_TOKEN_INVALID", "A valid CSRF token is required", getRequestId(request)));
    }
    const match = path.match(/^\/api\/projects\/([^/]+)/);
    if (match && !(await canAccessProject(env, session.user, decodeURIComponent(match[1]), MUTATING.has(request.method)))) {
      return reply.status(403).send(errorEnvelope("PROJECT_ACCESS_DENIED", "Project access denied", getRequestId(request)));
    }
  });
};
