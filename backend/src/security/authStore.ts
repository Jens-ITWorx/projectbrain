import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { AppEnv } from "../config/env.js";
import { prisma } from "../db/prisma.js";
import { hashPassword, verifyPassword } from "./password.js";

export type AuthUser = { id: string; username: string; role: "owner" | "member"; credentialVersion: number };
export type CreatedSession = { token: string; csrfToken: string; expiresAt: Date; user: AuthUser };

type MemoryUser = AuthUser & { passwordHash: string; disabledAt?: Date };
type MemorySession = { tokenHash: string; csrfToken: string; userId: string; credentialVersion: number; expiresAt: Date; revokedAt?: Date };
const memoryUsers = new Map<string, MemoryUser>();
const memorySessions = new Map<string, MemorySession>();

const tokenHash = (token: string, secret: string) => createHash("sha256").update(`${secret}:${token}`).digest("hex");
const publicUser = (user: AuthUser): AuthUser => ({ id: user.id, username: user.username, role: user.role, credentialVersion: user.credentialVersion });

export const initializeOwner = async (env: AppEnv): Promise<void> => {
  if (env.PROJECTBRAIN_DATA_SOURCE === "database") {
    const existing = await prisma.user.findUnique({ where: { username: env.PROJECTBRAIN_OWNER_USERNAME } });
    if (!existing) {
      try {
        await prisma.user.create({ data: { username: env.PROJECTBRAIN_OWNER_USERNAME, passwordHash: await hashPassword(env.PROJECTBRAIN_OWNER_PASSWORD), role: "owner" } });
      } catch (error) {
        if (!(typeof error === "object" && error !== null && "code" in error && error.code === "P2002")) throw error;
      }
    }
    return;
  }
  memoryUsers.clear();
  memorySessions.clear();
  memoryUsers.set(env.PROJECTBRAIN_OWNER_USERNAME, { id: `fixture-owner-${randomUUID()}`, username: env.PROJECTBRAIN_OWNER_USERNAME, passwordHash: await hashPassword(env.PROJECTBRAIN_OWNER_PASSWORD), role: "owner", credentialVersion: 1 });
};

export const authenticate = async (env: AppEnv, username: string, password: string): Promise<AuthUser | undefined> => {
  if (env.PROJECTBRAIN_DATA_SOURCE === "database") {
    const user = await prisma.user.findUnique({ where: { username } });
    if (!user || user.disabledAt || !(await verifyPassword(password, user.passwordHash))) return undefined;
    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    return publicUser(user);
  }
  const user = memoryUsers.get(username);
  return user && !user.disabledAt && await verifyPassword(password, user.passwordHash) ? publicUser(user) : undefined;
};

export const createSession = async (env: AppEnv, user: AuthUser): Promise<CreatedSession> => {
  const token = randomBytes(32).toString("base64url");
  const csrfToken = randomBytes(24).toString("base64url");
  const expiresAt = new Date(Date.now() + env.PROJECTBRAIN_SESSION_TTL_HOURS * 60 * 60 * 1000);
  const hash = tokenHash(token, env.PROJECTBRAIN_AUTH_SECRET);
  if (env.PROJECTBRAIN_DATA_SOURCE === "database") {
    await prisma.authSession.create({ data: { tokenHash: hash, csrfToken, userId: user.id, credentialVersion: user.credentialVersion, expiresAt } });
  } else {
    memorySessions.set(hash, { tokenHash: hash, csrfToken, userId: user.id, credentialVersion: user.credentialVersion, expiresAt });
  }
  return { token, csrfToken, expiresAt, user };
};

export const resolveSession = async (env: AppEnv, token: string): Promise<{ user: AuthUser; csrfToken: string } | undefined> => {
  const hash = tokenHash(token, env.PROJECTBRAIN_AUTH_SECRET);
  if (env.PROJECTBRAIN_DATA_SOURCE === "database") {
    const session = await prisma.authSession.findUnique({ where: { tokenHash: hash }, include: { user: true } });
    if (!session || session.revokedAt || session.expiresAt <= new Date() || session.user.disabledAt || session.credentialVersion !== session.user.credentialVersion) return undefined;
    const now = new Date();
    await prisma.authSession.update({
      where: { id: session.id },
      data: { lastSeenAt: now, expiresAt: new Date(now.getTime() + env.PROJECTBRAIN_SESSION_TTL_HOURS * 60 * 60 * 1000) },
    });
    return { user: publicUser(session.user), csrfToken: session.csrfToken };
  }
  const session = memorySessions.get(hash);
  const user = session ? [...memoryUsers.values()].find((item) => item.id === session.userId) : undefined;
  if (!session || !user || session.revokedAt || session.expiresAt <= new Date() || session.credentialVersion !== user.credentialVersion) return undefined;
  session.expiresAt = new Date(Date.now() + env.PROJECTBRAIN_SESSION_TTL_HOURS * 60 * 60 * 1000);
  return { user: publicUser(user), csrfToken: session.csrfToken };
};

export const revokeSession = async (env: AppEnv, token: string): Promise<void> => {
  const hash = tokenHash(token, env.PROJECTBRAIN_AUTH_SECRET);
  if (env.PROJECTBRAIN_DATA_SOURCE === "database") {
    await prisma.authSession.updateMany({ where: { tokenHash: hash, revokedAt: null }, data: { revokedAt: new Date() } });
  } else {
    const session = memorySessions.get(hash);
    if (session) session.revokedAt = new Date();
  }
};

export const rotatePassword = async (env: AppEnv, user: AuthUser, currentPassword: string, newPassword: string): Promise<boolean> => {
  const verified = await authenticate(env, user.username, currentPassword);
  if (!verified) return false;
  const passwordHash = await hashPassword(newPassword);
  if (env.PROJECTBRAIN_DATA_SOURCE === "database") {
    await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: user.id }, data: { passwordHash, credentialVersion: { increment: 1 } } });
      await tx.authSession.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } });
    });
  } else {
    const stored = memoryUsers.get(user.username);
    if (!stored) return false;
    stored.passwordHash = passwordHash;
    stored.credentialVersion += 1;
    for (const session of memorySessions.values()) if (session.userId === user.id) session.revokedAt = new Date();
  }
  return true;
};

export const canAccessProject = async (env: AppEnv, user: AuthUser, projectId: string, write = false): Promise<boolean> => {
  if (user.role === "owner") return true;
  if (env.PROJECTBRAIN_DATA_SOURCE !== "database") return false;
  const membership = await prisma.projectMembership.findFirst({ where: { userId: user.id, project: { OR: [{ id: projectId }, { slug: projectId }] } } });
  return Boolean(membership && (!write || membership.role !== "reader"));
};
