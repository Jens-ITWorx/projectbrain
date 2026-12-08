import prismaPackage from "@prisma/client";
import type { PrismaClient as PrismaClientType } from "@prisma/client";

const PrismaClient = prismaPackage.PrismaClient as new (options?: { datasourceUrl?: string }) => PrismaClientType;

const DEFAULT_CONNECTION_LIMIT = 10;

/**
 * Prisma sizes its pool as num_cpus * 2 + 1 per process, and inside a
 * container it sees every host core (20+ on Tower), so API and worker could
 * each open dozens of Postgres connections. Cap the pool unless the operator
 * already set connection_limit in DATABASE_URL.
 */
export const withConnectionLimit = (databaseUrl: string | undefined, limitValue = process.env.PROJECTBRAIN_DB_CONNECTION_LIMIT): string | undefined => {
  if (!databaseUrl) return undefined;
  try {
    const url = new URL(databaseUrl);
    if (url.searchParams.has("connection_limit")) return databaseUrl;
    const parsed = Number.parseInt(limitValue ?? "", 10);
    const limit = Number.isFinite(parsed) && parsed > 0 && parsed <= 100 ? parsed : DEFAULT_CONNECTION_LIMIT;
    url.searchParams.set("connection_limit", String(limit));
    return url.toString();
  } catch {
    return databaseUrl;
  }
};

let prismaClient: PrismaClientType | undefined;

export const getPrismaClient = (): PrismaClientType => {
  const datasourceUrl = withConnectionLimit(process.env.DATABASE_URL);
  prismaClient ??= datasourceUrl ? new PrismaClient({ datasourceUrl }) : new PrismaClient();
  return prismaClient;
};

export const prisma = new Proxy({} as PrismaClientType, {
  get(_target, property, receiver) {
    return Reflect.get(getPrismaClient(), property, receiver);
  },
});
