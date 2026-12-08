import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import type { AppEnv } from "../config/env.js";

type SignedPayload = Record<string, unknown> & { kind: string; exp: number; iat: number; jti: string };
type OAuthClient = SignedPayload & { kind: "client"; redirectUris: string[]; clientName: string };
type AuthorizationCode = SignedPayload & { kind: "code"; clientId: string; redirectUri: string; codeChallenge: string; scope: string; subject: string; credentialVersion: number; audience: string };
type AccessToken = SignedPayload & { kind: "access"; clientId: string; scope: string; subject: string; credentialVersion: number; audience: string };
type RefreshToken = SignedPayload & { kind: "refresh"; clientId: string; scope: string; subject: string; credentialVersion: number; audience: string };

const encode = (value: unknown) => Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
const signPart = (part: string, secret: string) => createHmac("sha256", secret).update(part).digest("base64url");

const issue = <T extends SignedPayload>(payload: Omit<T, "iat" | "jti">, secret: string): string => {
  const body = encode({ ...payload, iat: Math.floor(Date.now() / 1000), jti: randomUUID() });
  return `${body}.${signPart(body, secret)}`;
};

const read = <T extends SignedPayload>(token: string, secret: string, kind: T["kind"]): T => {
  const [body, signature, extra] = token.split(".");
  if (!body || !signature || extra) throw new Error("OAUTH_TOKEN_INVALID");
  const expected = Buffer.from(signPart(body, secret));
  const provided = Buffer.from(signature);
  if (expected.length !== provided.length || !timingSafeEqual(expected, provided)) throw new Error("OAUTH_TOKEN_INVALID");
  const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as T;
  if (payload.kind !== kind || !Number.isFinite(payload.exp) || payload.exp <= Math.floor(Date.now() / 1000)) throw new Error("OAUTH_TOKEN_EXPIRED");
  return payload;
};

const secondsFromNow = (seconds: number) => Math.floor(Date.now() / 1000) + seconds;
const consumedAuthorizationCodes = new Map<string, number>();
const isAllowedRedirect = (value: string): boolean => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || (url.protocol === "http:" && ["127.0.0.1", "localhost"].includes(url.hostname));
  } catch { return false; }
};

export const registerOAuthClient = (env: AppEnv, input: { redirectUris: string[]; clientName?: string }) => {
  const redirectUris = [...new Set(input.redirectUris)].filter(isAllowedRedirect);
  if (!redirectUris.length || redirectUris.length !== input.redirectUris.length) throw new Error("OAUTH_REDIRECT_INVALID");
  const clientId = issue<OAuthClient>({ kind: "client", exp: secondsFromNow(365 * 24 * 60 * 60), redirectUris, clientName: input.clientName?.slice(0, 120) || "ChatGPT" }, env.PROJECTBRAIN_AUTH_SECRET);
  return { clientId, redirectUris };
};

export const verifyOAuthClient = (env: AppEnv, clientId: string, redirectUri: string): OAuthClient => {
  const client = read<OAuthClient>(clientId, env.PROJECTBRAIN_AUTH_SECRET, "client");
  if (!client.redirectUris.includes(redirectUri)) throw new Error("OAUTH_REDIRECT_INVALID");
  return client;
};

export const issueAuthorizationCode = (env: AppEnv, input: Omit<AuthorizationCode, keyof SignedPayload | "kind">): string =>
  issue<AuthorizationCode>({ ...input, kind: "code", exp: secondsFromNow(5 * 60) }, env.PROJECTBRAIN_AUTH_SECRET);

export const exchangeAuthorizationCode = (env: AppEnv, input: { code: string; clientId: string; redirectUri: string; codeVerifier: string }) => {
  const code = read<AuthorizationCode>(input.code, env.PROJECTBRAIN_AUTH_SECRET, "code");
  for (const [jti, expiry] of consumedAuthorizationCodes) if (expiry <= Math.floor(Date.now() / 1000)) consumedAuthorizationCodes.delete(jti);
  if (consumedAuthorizationCodes.has(code.jti)) throw new Error("OAUTH_CODE_ALREADY_USED");
  if (code.clientId !== input.clientId || code.redirectUri !== input.redirectUri) throw new Error("OAUTH_CODE_INVALID");
  const challenge = createHash("sha256").update(input.codeVerifier).digest("base64url");
  if (challenge !== code.codeChallenge) throw new Error("OAUTH_PKCE_INVALID");
  consumedAuthorizationCodes.set(code.jti, code.exp);
  return issueTokenPair(env, code);
};

const issueTokenPair = (env: AppEnv, input: { clientId: string; scope: string; subject: string; credentialVersion: number; audience: string }) => ({
  accessToken: issue<AccessToken>({ ...input, kind: "access", exp: secondsFromNow(60 * 60) }, env.PROJECTBRAIN_AUTH_SECRET),
  refreshToken: issue<RefreshToken>({ ...input, kind: "refresh", exp: secondsFromNow(30 * 24 * 60 * 60) }, env.PROJECTBRAIN_AUTH_SECRET),
  expiresIn: 3600,
});

export const exchangeRefreshToken = (env: AppEnv, token: string, clientId: string) => {
  const refresh = read<RefreshToken>(token, env.PROJECTBRAIN_AUTH_SECRET, "refresh");
  if (refresh.clientId !== clientId) throw new Error("OAUTH_CLIENT_INVALID");
  return issueTokenPair(env, refresh);
};

export const verifyMcpAccessToken = (env: AppEnv, token: string): AccessToken => {
  const access = read<AccessToken>(token, env.PROJECTBRAIN_AUTH_SECRET, "access");
  const expectedAudience = `${env.PROJECTBRAIN_PUBLIC_URL?.replace(/\/$/, "")}/mcp`;
  if (!env.PROJECTBRAIN_MCP_ENABLED || access.audience !== expectedAudience || !access.scope.split(" ").includes("mcp:tools")) throw new Error("MCP_TOKEN_INVALID");
  return access;
};
