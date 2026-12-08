import { afterAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { prisma } from "../src/db/prisma.js";
import { pruneRetainedData } from "../src/services/dataRetention.js";

const databaseUrl = process.env.TEST_DATABASE_URL;
if (databaseUrl) process.env.DATABASE_URL = databaseUrl;
const databaseDescribe = databaseUrl ? describe : describe.skip;
const marker = `retention-proof-${randomUUID()}`;

databaseDescribe("data retention (database)", () => {
  afterAll(async () => {
    await prisma.idempotencyRecord.deleteMany({ where: { key: { startsWith: marker } } });
    await prisma.mcpAuditEvent.deleteMany({ where: { actor: marker } });
    await prisma.user.deleteMany({ where: { username: marker } });
    await prisma.$disconnect();
  });

  it("removes expired sessions and idempotency records but keeps audit history by default", async () => {
    const now = new Date();
    const old = new Date(now.getTime() - 400 * 24 * 60 * 60_000);
    const user = await prisma.user.create({ data: { username: marker, passwordHash: "not-a-real-hash" } });
    await prisma.authSession.createMany({ data: [
      { tokenHash: `${marker}-expired`, csrfToken: "c", userId: user.id, credentialVersion: 1, expiresAt: new Date(now.getTime() - 3 * 24 * 60 * 60_000) },
      { tokenHash: `${marker}-live`, csrfToken: "c", userId: user.id, credentialVersion: 1, expiresAt: new Date(now.getTime() + 60 * 60_000) },
    ] });
    await prisma.idempotencyRecord.createMany({ data: [
      { method: "POST", path: "/x", key: `${marker}-expired`, requestHash: "h", statusCode: 201, responseJson: {}, expiresAt: new Date(now.getTime() - 3 * 24 * 60 * 60_000) },
      { method: "POST", path: "/x", key: `${marker}-live`, requestHash: "h", statusCode: 201, responseJson: {}, expiresAt: new Date(now.getTime() + 60 * 60_000) },
    ] });
    await prisma.mcpAuditEvent.create({ data: { operationId: randomUUID(), actor: marker, toolName: "proof", outcome: "succeeded", durationMs: 1, createdAt: old } });

    await pruneRetainedData(0, now);
    expect(await prisma.authSession.count({ where: { userId: user.id } })).toBe(1);
    expect(await prisma.idempotencyRecord.count({ where: { key: { startsWith: marker } } })).toBe(1);
    expect(await prisma.mcpAuditEvent.count({ where: { actor: marker } })).toBe(1);

    await pruneRetainedData(365, now);
    expect(await prisma.mcpAuditEvent.count({ where: { actor: marker } })).toBe(0);
  });
});
