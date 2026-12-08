import prismaPackage from "@prisma/client";
import type { PrismaClient as PrismaClientType } from "@prisma/client";

const PrismaClient = prismaPackage.PrismaClient as new () => PrismaClientType;

let prismaClient: PrismaClientType | undefined;

export const getPrismaClient = (): PrismaClientType => {
  prismaClient ??= new PrismaClient();
  return prismaClient;
};

export const prisma = new Proxy({} as PrismaClientType, {
  get(_target, property, receiver) {
    return Reflect.get(getPrismaClient(), property, receiver);
  },
});
