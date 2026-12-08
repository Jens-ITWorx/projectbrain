type IdempotencyRecord<T> = {
  statusCode: number;
  body: T;
};

const idempotencyStore = new Map<string, IdempotencyRecord<unknown>>();

export const getIdempotencyKey = (
  method: string,
  path: string,
  idempotencyKey: string,
): string => `${method.toUpperCase()} ${path.split("?")[0]} ${idempotencyKey}`;

export const getIdempotentResponse = <T>(
  key: string,
): IdempotencyRecord<T> | undefined =>
  idempotencyStore.get(key) as IdempotencyRecord<T> | undefined;

export const setIdempotentResponse = <T>(
  key: string,
  response: IdempotencyRecord<T>,
): IdempotencyRecord<T> => {
  idempotencyStore.set(key, response);
  return response;
};

const durableCoordinates = (cacheKey: string) => ({
  method: "MUTATION",
  path: cacheKey,
  key: cacheKey,
});

export const getDurableIdempotentResponse = async <T>(
  cacheKey: string,
  useDatabase: boolean,
): Promise<IdempotencyRecord<T> | undefined> => {
  if (!useDatabase) return getIdempotentResponse<T>(cacheKey);
  const coordinates = durableCoordinates(cacheKey);
  const record = await prisma.idempotencyRecord.findUnique({
    where: { method_path_key: coordinates },
  });
  if (!record || record.expiresAt <= new Date()) return undefined;
  return { statusCode: record.statusCode, body: record.responseJson as T };
};

export const setDurableIdempotentResponse = async <T>(
  cacheKey: string,
  response: IdempotencyRecord<T>,
  useDatabase: boolean,
): Promise<IdempotencyRecord<T>> => {
  if (!useDatabase) return setIdempotentResponse(cacheKey, response);
  const coordinates = durableCoordinates(cacheKey);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await prisma.idempotencyRecord.upsert({
    where: { method_path_key: coordinates },
    create: {
      ...coordinates,
      requestHash: createHash("sha256").update(cacheKey).digest("hex"),
      statusCode: response.statusCode,
      responseJson: JSON.parse(JSON.stringify(response.body)),
      expiresAt,
    },
    update: {
      statusCode: response.statusCode,
      responseJson: JSON.parse(JSON.stringify(response.body)),
      expiresAt,
    },
  });
  return response;
};
import { createHash } from "node:crypto";
import { prisma } from "../db/prisma.js";
