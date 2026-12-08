import type { FastifyInstance } from "fastify";
import { apiPaths, loginCredentialsSchema, rotatePasswordSchema } from "@projectbrain/contracts";
import type { AppEnv } from "../config/env.js";
import { authenticate, createSession, revokeSession, rotatePassword } from "../security/authStore.js";
import { SESSION_COOKIE, sessionCookieOptions } from "../plugins/authentication.js";
import { getRequestId } from "../plugins/requestId.js";
import { errorEnvelope, successEnvelope } from "../utils/envelope.js";

export const registerAuthRoutes = async (app: FastifyInstance, options: { env: AppEnv }) => {
  const { env } = options;
  app.post(apiPaths.auth.login, { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } }, async (request, reply) => {
    const parsed = loginCredentialsSchema.safeParse(request.body);
    if (!parsed.success) {
      request.log.warn({ requestId: getRequestId(request), invalidFields: parsed.error.issues.map((issue) => issue.path.join(".")) }, "Authentication request validation failed");
      return reply.status(400).send(errorEnvelope("AUTH_VALIDATION_FAILED", "Valid credentials are required", getRequestId(request)));
    }
    const user = await authenticate(env, parsed.data.username, parsed.data.password);
    if (!user) {
      request.log.warn({ requestId: getRequestId(request), code: "INVALID_CREDENTIALS" }, "Authentication failed");
      return reply.status(401).send(errorEnvelope("INVALID_CREDENTIALS", "Invalid username or password", getRequestId(request)));
    }
    const session = await createSession(env, user);
    request.log.info({ requestId: getRequestId(request), userId: user.id, role: user.role }, "Authentication succeeded");
    reply.setCookie(SESSION_COOKIE, session.token, sessionCookieOptions(env));
    return successEnvelope({ user: { id: user.id, username: user.username, role: user.role }, csrfToken: session.csrfToken, expiresAt: session.expiresAt.toISOString() }, getRequestId(request));
  });

  app.get(apiPaths.auth.session, async (request) => successEnvelope({ user: request.authUser, csrfToken: request.authCsrfToken }, getRequestId(request)));

  app.post(apiPaths.auth.logout, async (request, reply) => {
    const signedToken = request.cookies[SESSION_COOKIE];
    const unsigned = signedToken ? request.unsignCookie(signedToken) : undefined;
    const token = unsigned?.valid ? unsigned.value : undefined;
    if (token) await revokeSession(env, token);
    reply.clearCookie(SESSION_COOKIE, { path: "/api" });
    return successEnvelope({ loggedOut: true }, getRequestId(request));
  });

  app.post(apiPaths.auth.rotatePassword, async (request, reply) => {
    const parsed = rotatePasswordSchema.safeParse(request.body);
    if (!parsed.success || !request.authUser) return reply.status(400).send(errorEnvelope("PASSWORD_ROTATION_INVALID", "Valid current and new passwords are required", getRequestId(request)));
    const rotated = await rotatePassword(env, request.authUser, parsed.data.currentPassword, parsed.data.newPassword);
    if (!rotated) return reply.status(403).send(errorEnvelope("CURRENT_PASSWORD_INVALID", "Current password is invalid", getRequestId(request)));
    reply.clearCookie(SESSION_COOKIE, { path: "/api" });
    return successEnvelope({ rotated: true, loginRequired: true }, getRequestId(request));
  });
};
