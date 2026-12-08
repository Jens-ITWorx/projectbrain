import type { FastifyInstance } from "fastify";
import { apiPaths } from "@projectbrain/contracts";
import type { AppEnv } from "../config/env.js";
import { SESSION_COOKIE, sessionCookieOptions } from "../plugins/authentication.js";
import { getRequestId } from "../plugins/requestId.js";
import { authenticate, createSession } from "../security/authStore.js";
import { consumeEntraAttempt, createEntraAuthorization, exchangeEntraCode, getEntraLinkStatus, isEntraConfigured, linkEntraIdentity, resolveEntraUser, unlinkEntraIdentity } from "../security/entraOidc.js";
import { errorEnvelope, successEnvelope } from "../utils/envelope.js";

const callbackQuery = (query: unknown) => {
  const value = query as Record<string, unknown> | undefined;
  return { code: typeof value?.code === "string" ? value.code : undefined, state: typeof value?.state === "string" ? value.state : undefined, error: typeof value?.error === "string" ? value.error : undefined };
};
const requestedReturnTo = (query: unknown) => {
  const value = (query as Record<string, unknown> | undefined)?.returnTo;
  return typeof value === "string" ? value : undefined;
};
const errorRedirect = (env: AppEnv, code: string) => new URL(`/login?entraError=${encodeURIComponent(code)}`, env.PROJECTBRAIN_PUBLIC_URL).toString();

export const registerEntraAuthRoutes = async (app: FastifyInstance, options: { env: AppEnv }) => {
  const { env } = options;
  app.get(apiPaths.auth.entraConfig, async (request) => successEnvelope({ enabled: isEntraConfigured(env), provider: "microsoft-entra" }, getRequestId(request)));

  app.get(apiPaths.auth.entraStart, { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (request, reply) => {
    if (!isEntraConfigured(env)) return reply.status(503).send(errorEnvelope("ENTRA_NOT_CONFIGURED", "Microsoft Entra login is not configured", getRequestId(request)));
    const authorizationUrl = await createEntraAuthorization(env, { purpose: "login", returnTo: requestedReturnTo(request.query) });
    return reply.redirect(authorizationUrl);
  });

  app.get(apiPaths.auth.entraCallback, { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } }, async (request, reply) => {
    if (!isEntraConfigured(env)) return reply.status(503).send(errorEnvelope("ENTRA_NOT_CONFIGURED", "Microsoft Entra login is not configured", getRequestId(request)));
    const query = callbackQuery(request.query);
    if (query.error || !query.code || !query.state) return reply.redirect(errorRedirect(env, query.error === "access_denied" ? "cancelled" : "invalid_callback"));
    try {
      const attempt = await consumeEntraAttempt(env, query.state);
      if (!attempt) return reply.redirect(errorRedirect(env, "expired_attempt"));
      const profile = await exchangeEntraCode(env, query.code, attempt);
      const user = attempt.purpose === "link" && attempt.userId
        ? await linkEntraIdentity(attempt.userId, profile)
        : await resolveEntraUser(profile);
      if (!user) return reply.redirect(errorRedirect(env, "not_linked"));
      const session = await createSession(env, user);
      reply.setCookie(SESSION_COOKIE, session.token, sessionCookieOptions(env));
      request.log.info({ requestId: getRequestId(request), userId: user.id, provider: "microsoft-entra", purpose: attempt.purpose }, "Entra authentication succeeded");
      return reply.redirect(new URL(attempt.returnTo, env.PROJECTBRAIN_PUBLIC_URL).toString());
    } catch (error) {
      request.log.warn({ requestId: getRequestId(request), provider: "microsoft-entra", errorCode: error instanceof Error ? error.message : "ENTRA_UNKNOWN_ERROR" }, "Entra authentication failed");
      return reply.redirect(errorRedirect(env, "authentication_failed"));
    }
  });

  app.get(apiPaths.auth.entraStatus, async (request) => {
    const status = request.authUser && env.PROJECTBRAIN_DATA_SOURCE === "database" ? await getEntraLinkStatus(request.authUser.id) : { linked: false };
    return successEnvelope({ enabled: isEntraConfigured(env), ...status }, getRequestId(request));
  });

  app.post(apiPaths.auth.entraLinkStart, async (request, reply) => {
    if (!request.authUser) return reply.status(401).send(errorEnvelope("AUTHENTICATION_REQUIRED", "Authentication required", getRequestId(request)));
    if (!isEntraConfigured(env)) return reply.status(503).send(errorEnvelope("ENTRA_NOT_CONFIGURED", "Microsoft Entra login is not configured", getRequestId(request)));
    const authorizationUrl = await createEntraAuthorization(env, { purpose: "link", userId: request.authUser.id, returnTo: "/settings" });
    return successEnvelope({ authorizationUrl }, getRequestId(request));
  });

  app.delete(apiPaths.auth.entraIdentity, async (request, reply) => {
    if (!request.authUser) return reply.status(401).send(errorEnvelope("AUTHENTICATION_REQUIRED", "Authentication required", getRequestId(request)));
    if (!isEntraConfigured(env)) return reply.status(503).send(errorEnvelope("ENTRA_NOT_CONFIGURED", "Microsoft Entra login is not configured", getRequestId(request)));
    const currentPassword = (request.body as { currentPassword?: unknown } | undefined)?.currentPassword;
    if (typeof currentPassword !== "string" || currentPassword.length < 12) return reply.status(400).send(errorEnvelope("PASSWORD_REQUIRED", "The local owner password is required to unlink Microsoft Entra", getRequestId(request)));
    const verified = await authenticate(env, request.authUser.username, currentPassword);
    if (!verified) return reply.status(403).send(errorEnvelope("CURRENT_PASSWORD_INVALID", "Current password is invalid", getRequestId(request)));
    await unlinkEntraIdentity(request.authUser.id);
    return successEnvelope({ unlinked: true }, getRequestId(request));
  });
};
