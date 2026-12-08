import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import type { AppEnv } from "../config/env.js";
import { authenticate } from "../security/authStore.js";
import { exchangeAuthorizationCode, exchangeRefreshToken, issueAuthorizationCode, registerOAuthClient, verifyOAuthClient } from "../security/mcpOAuth.js";

const escapeHtml = (value: string) => value.replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[char] ?? char));
const oauthError = (reply: FastifyReply, error: string, description: string, status = 400) => reply.status(status).send({ error, error_description: description });

const authorizeSchema = z.object({
  response_type: z.literal("code"), client_id: z.string().min(1), redirect_uri: z.string().url(),
  state: z.string().optional().default(""), scope: z.string().optional().default("mcp:tools"),
  code_challenge: z.string().min(43).max(128), code_challenge_method: z.literal("S256"),
  resource: z.string().url().optional(), username: z.string().optional(), password: z.string().optional(),
});

export const registerMcpOAuthRoutes = async (app: FastifyInstance, options: { env: AppEnv }) => {
  const { env } = options;
  const base = () => env.PROJECTBRAIN_PUBLIC_URL?.replace(/\/$/, "") ?? "";

  app.get("/.well-known/oauth-authorization-server", async () => ({
    issuer: base(), authorization_endpoint: `${base()}/oauth/authorize`, token_endpoint: `${base()}/oauth/token`, registration_endpoint: `${base()}/oauth/register`,
    response_types_supported: ["code"], grant_types_supported: ["authorization_code", "refresh_token"],
    token_endpoint_auth_methods_supported: ["none"], code_challenge_methods_supported: ["S256"], scopes_supported: ["mcp:tools"],
  }));
  app.get("/.well-known/oauth-protected-resource", async () => ({ resource: `${base()}/mcp`, authorization_servers: [base()], scopes_supported: ["mcp:tools"], bearer_methods_supported: ["header"] }));
  app.get("/.well-known/oauth-protected-resource/mcp", async () => ({ resource: `${base()}/mcp`, authorization_servers: [base()], scopes_supported: ["mcp:tools"], bearer_methods_supported: ["header"] }));

  app.post("/oauth/register", async (request, reply) => {
    const parsed = z.object({ redirect_uris: z.array(z.string().url()).min(1).max(10), client_name: z.string().optional(), token_endpoint_auth_method: z.literal("none").optional() }).safeParse(request.body);
    if (!parsed.success) return oauthError(reply, "invalid_client_metadata", "Valid redirect_uris are required");
    try {
      const client = registerOAuthClient(env, { redirectUris: parsed.data.redirect_uris, clientName: parsed.data.client_name });
      return reply.status(201).send({ client_id: client.clientId, client_id_issued_at: Math.floor(Date.now() / 1000), client_name: parsed.data.client_name ?? "ChatGPT", redirect_uris: client.redirectUris, token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"] });
    } catch { return oauthError(reply, "invalid_redirect_uri", "Only HTTPS and local development redirect URIs are allowed"); }
  });

  const renderAuthorization = (query: Record<string, unknown>, message?: string) => {
    const hidden = Object.entries(query).filter(([key]) => !["username", "password"].includes(key)).map(([key, value]) => `<input type="hidden" name="${escapeHtml(key)}" value="${escapeHtml(String(value ?? ""))}">`).join("");
    return `<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>ProjectBrain koppelen</title></head><body><main><h1>ProjectBrain koppelen met ChatGPT</h1><p>Geef ChatGPT toegang tot de repositories die je expliciet aan ProjectBrain-projecten hebt gekoppeld. Wijzigingen gebeuren op geldige niet-standaardbranches en gaan via pull requests.</p>${message ? `<p role="alert">${escapeHtml(message)}</p>` : ""}<form method="post" action="/oauth/authorize">${hidden}<label>ProjectBrain-gebruiker <input name="username" autocomplete="username" required></label><br><label>Wachtwoord <input type="password" name="password" autocomplete="current-password" required></label><br><button type="submit">Toegang verlenen</button></form></main></body></html>`;
  };

  app.get("/oauth/authorize", async (request, reply) => {
    const parsed = authorizeSchema.safeParse(request.query);
    if (!parsed.success || parsed.data.scope.split(" ").some((scope) => scope !== "mcp:tools")) return oauthError(reply, "invalid_request", "OAuth authorization request is invalid");
    try { verifyOAuthClient(env, parsed.data.client_id, parsed.data.redirect_uri); } catch { return oauthError(reply, "invalid_client", "OAuth client or redirect URI is invalid", 401); }
    return reply.type("text/html; charset=utf-8").send(renderAuthorization(parsed.data));
  });

  app.post("/oauth/authorize", { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } }, async (request, reply) => {
    const parsed = authorizeSchema.safeParse(request.body);
    if (!parsed.success || !parsed.data.username || !parsed.data.password) return oauthError(reply, "invalid_request", "OAuth authorization request is invalid");
    try { verifyOAuthClient(env, parsed.data.client_id, parsed.data.redirect_uri); } catch { return oauthError(reply, "invalid_client", "OAuth client or redirect URI is invalid", 401); }
    const user = await authenticate(env, parsed.data.username, parsed.data.password);
    if (!user || user.role !== "owner") return reply.status(401).type("text/html; charset=utf-8").send(renderAuthorization(parsed.data, "Ongeldige ProjectBrain-inloggegevens."));
    const audience = parsed.data.resource ?? `${base()}/mcp`;
    if (audience !== `${base()}/mcp`) return oauthError(reply, "invalid_target", "Requested MCP resource is not available");
    const code = issueAuthorizationCode(env, { clientId: parsed.data.client_id, redirectUri: parsed.data.redirect_uri, codeChallenge: parsed.data.code_challenge, scope: "mcp:tools", subject: user.username, credentialVersion: user.credentialVersion, audience });
    const redirect = new URL(parsed.data.redirect_uri); redirect.searchParams.set("code", code); if (parsed.data.state) redirect.searchParams.set("state", parsed.data.state);
    return reply.redirect(redirect.toString());
  });

  app.post("/oauth/token", async (request, reply) => {
    const body = request.body as Record<string, string> | undefined;
    if (!body?.grant_type || !body.client_id) return oauthError(reply, "invalid_request", "grant_type and client_id are required");
    try {
      const pair = body.grant_type === "authorization_code"
        ? exchangeAuthorizationCode(env, { code: body.code, clientId: body.client_id, redirectUri: body.redirect_uri, codeVerifier: body.code_verifier })
        : body.grant_type === "refresh_token"
          ? exchangeRefreshToken(env, body.refresh_token, body.client_id)
          : undefined;
      if (!pair) return oauthError(reply, "unsupported_grant_type", "Only authorization_code and refresh_token are supported");
      return { access_token: pair.accessToken, token_type: "Bearer", expires_in: pair.expiresIn, refresh_token: pair.refreshToken, scope: "mcp:tools" };
    } catch { return oauthError(reply, "invalid_grant", "The authorization grant is invalid or expired", 401); }
  });
};
