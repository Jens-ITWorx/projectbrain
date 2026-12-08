import { createHash, randomBytes } from "node:crypto";
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import type { AppEnv } from "../config/env.js";
import { prisma } from "../db/prisma.js";
import type { AuthUser } from "./authStore.js";

const PROVIDER = "microsoft-entra";
const ATTEMPT_TTL_MS = 10 * 60 * 1000;
const remoteKeySets = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

export type EntraProfile = {
  tenantId: string;
  subject: string;
  displayName?: string;
  preferredUsername?: string;
};

export type EntraAttempt = {
  purpose: "login" | "link";
  userId?: string;
  codeVerifier: string;
  nonce: string;
  returnTo: string;
};

export const isEntraConfigured = (env: AppEnv) => Boolean(
  env.PROJECTBRAIN_ENTRA_TENANT_ID
  && env.PROJECTBRAIN_ENTRA_CLIENT_ID
  && env.PROJECTBRAIN_ENTRA_CLIENT_SECRET
  && env.PROJECTBRAIN_PUBLIC_URL,
);

const requireConfiguration = (env: AppEnv) => {
  if (!isEntraConfigured(env)) throw new Error("ENTRA_NOT_CONFIGURED");
  return {
    tenantId: env.PROJECTBRAIN_ENTRA_TENANT_ID!,
    clientId: env.PROJECTBRAIN_ENTRA_CLIENT_ID!,
    clientSecret: env.PROJECTBRAIN_ENTRA_CLIENT_SECRET!,
    redirectUri: new URL("/api/auth/entra/callback", env.PROJECTBRAIN_PUBLIC_URL!).toString(),
  };
};

const sha256 = (value: string) => createHash("sha256").update(value).digest();
const stateHash = (state: string) => sha256(state).toString("hex");
const safeReturnTo = (value?: string) => value && value.startsWith("/") && !value.startsWith("//") && !value.includes("\\") ? value : "/";

export const createEntraAuthorization = async (
  env: AppEnv,
  input: { purpose: "login" | "link"; userId?: string; returnTo?: string },
) => {
  const config = requireConfiguration(env);
  if (env.PROJECTBRAIN_DATA_SOURCE !== "database") throw new Error("ENTRA_DATABASE_REQUIRED");
  if (input.purpose === "link" && !input.userId) throw new Error("ENTRA_LINK_USER_REQUIRED");

  const state = randomBytes(32).toString("base64url");
  const nonce = randomBytes(32).toString("base64url");
  const codeVerifier = randomBytes(64).toString("base64url");
  const codeChallenge = sha256(codeVerifier).toString("base64url");
  await prisma.$transaction([
    prisma.oidcLoginAttempt.deleteMany({ where: { expiresAt: { lte: new Date() } } }),
    prisma.oidcLoginAttempt.create({ data: {
      stateHash: stateHash(state), provider: PROVIDER, purpose: input.purpose, userId: input.userId,
      codeVerifier, nonce, returnTo: safeReturnTo(input.returnTo), expiresAt: new Date(Date.now() + ATTEMPT_TTL_MS),
    } }),
  ]);

  const authorizationUrl = new URL(`https://login.microsoftonline.com/${config.tenantId}/oauth2/v2.0/authorize`);
  authorizationUrl.search = new URLSearchParams({
    client_id: config.clientId,
    response_type: "code",
    redirect_uri: config.redirectUri,
    response_mode: "query",
    scope: "openid profile email",
    state,
    nonce,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return authorizationUrl.toString();
};

export const consumeEntraAttempt = async (env: AppEnv, state: string): Promise<EntraAttempt | undefined> => {
  requireConfiguration(env);
  const attempt = await prisma.oidcLoginAttempt.findUnique({ where: { stateHash: stateHash(state) } });
  if (!attempt) return undefined;
  await prisma.oidcLoginAttempt.delete({ where: { id: attempt.id } });
  if (attempt.expiresAt <= new Date() || attempt.provider !== PROVIDER || !["login", "link"].includes(attempt.purpose)) return undefined;
  return {
    purpose: attempt.purpose as "login" | "link",
    userId: attempt.userId ?? undefined,
    codeVerifier: attempt.codeVerifier,
    nonce: attempt.nonce,
    returnTo: safeReturnTo(attempt.returnTo),
  };
};

const stringClaim = (payload: JWTPayload, key: string) => typeof payload[key] === "string" ? payload[key] as string : undefined;

export const exchangeEntraCode = async (env: AppEnv, code: string, attempt: EntraAttempt): Promise<EntraProfile> => {
  const config = requireConfiguration(env);
  const tokenEndpoint = `https://login.microsoftonline.com/${config.tenantId}/oauth2/v2.0/token`;
  const response = await fetch(tokenEndpoint, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      code_verifier: attempt.codeVerifier,
      grant_type: "authorization_code",
      redirect_uri: config.redirectUri,
      scope: "openid profile email",
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const tokenResult = await response.json() as { id_token?: string };
  if (!response.ok || !tokenResult.id_token) throw new Error("ENTRA_TOKEN_EXCHANGE_FAILED");

  const jwksUrl = `https://login.microsoftonline.com/${config.tenantId}/discovery/v2.0/keys`;
  const keySet = remoteKeySets.get(jwksUrl) ?? createRemoteJWKSet(new URL(jwksUrl));
  remoteKeySets.set(jwksUrl, keySet);
  const issuer = `https://login.microsoftonline.com/${config.tenantId}/v2.0`;
  const { payload } = await jwtVerify(tokenResult.id_token, keySet, { issuer, audience: config.clientId, algorithms: ["RS256"] });
  if (payload.nonce !== attempt.nonce) throw new Error("ENTRA_NONCE_INVALID");
  const tenantId = stringClaim(payload, "tid");
  const subject = stringClaim(payload, "oid");
  if (!tenantId || tenantId.toLowerCase() !== config.tenantId.toLowerCase() || !subject) throw new Error("ENTRA_IDENTITY_INVALID");
  return {
    tenantId,
    subject,
    displayName: stringClaim(payload, "name"),
    preferredUsername: stringClaim(payload, "preferred_username"),
  };
};

const publicUser = (user: { id: string; username: string; role: "owner" | "member"; credentialVersion: number }): AuthUser => ({
  id: user.id, username: user.username, role: user.role, credentialVersion: user.credentialVersion,
});

export const resolveEntraUser = async (profile: EntraProfile): Promise<AuthUser | undefined> => {
  const identity = await prisma.externalIdentity.findUnique({
    where: { provider_tenantId_subject: { provider: PROVIDER, tenantId: profile.tenantId, subject: profile.subject } },
    include: { user: true },
  });
  if (!identity || identity.user.disabledAt) return undefined;
  await prisma.$transaction([
    prisma.externalIdentity.update({ where: { id: identity.id }, data: { displayName: profile.displayName, preferredUsername: profile.preferredUsername, lastLoginAt: new Date() } }),
    prisma.user.update({ where: { id: identity.userId }, data: { lastLoginAt: new Date() } }),
  ]);
  return publicUser(identity.user);
};

export const linkEntraIdentity = async (userId: string, profile: EntraProfile): Promise<AuthUser> => {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const existingIdentity = await prisma.externalIdentity.findUnique({ where: { provider_tenantId_subject: { provider: PROVIDER, tenantId: profile.tenantId, subject: profile.subject } } });
  if (existingIdentity && existingIdentity.userId !== userId) throw new Error("ENTRA_IDENTITY_ALREADY_LINKED");
  await prisma.externalIdentity.upsert({
    where: { provider_userId: { provider: PROVIDER, userId } },
    create: { provider: PROVIDER, tenantId: profile.tenantId, subject: profile.subject, userId, displayName: profile.displayName, preferredUsername: profile.preferredUsername, lastLoginAt: new Date() },
    update: { tenantId: profile.tenantId, subject: profile.subject, displayName: profile.displayName, preferredUsername: profile.preferredUsername, lastLoginAt: new Date() },
  });
  return publicUser(user);
};

export const getEntraLinkStatus = async (userId: string) => {
  const identity = await prisma.externalIdentity.findUnique({ where: { provider_userId: { provider: PROVIDER, userId } } });
  return { linked: Boolean(identity), displayName: identity?.displayName ?? undefined, preferredUsername: identity?.preferredUsername ?? undefined };
};

export const unlinkEntraIdentity = async (userId: string) => {
  await prisma.externalIdentity.deleteMany({ where: { provider: PROVIDER, userId } });
};
