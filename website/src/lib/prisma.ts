import { Prisma, PrismaClient } from "@prisma/client";
import { istWallClockDate } from "@/lib/ist-now";

const modelFields = new Map<string, Set<string>>(
  Prisma.dmmf.datamodel.models.map((m) => [m.name, new Set(m.fields.map((f) => f.name))]),
);

function stampIstFields(model: string, data: unknown, kind: "create" | "update") {
  if (!data || typeof data !== "object" || Array.isArray(data)) return;
  const fields = modelFields.get(model);
  if (!fields) return;
  const row = data as Record<string, unknown>;
  const now = istWallClockDate();
  if (kind === "update") {
    if (fields.has("updatedAt")) row.updatedAt = now;
    return;
  }
  if (row.createdAt === undefined && fields.has("createdAt")) row.createdAt = now;
  if (row.updatedAt === undefined && fields.has("updatedAt")) row.updatedAt = now;
  if (row.lastSeenAt === undefined && fields.has("lastSeenAt")) row.lastSeenAt = now;
}

function stampWritePayload(model: string, operation: string, args: Record<string, unknown>) {
  if (operation === "create" || operation === "createMany") {
    if (operation === "createMany" && Array.isArray(args.data)) {
      for (const row of args.data) stampIstFields(model, row, "create");
    } else {
      stampIstFields(model, args.data, "create");
    }
    return;
  }
  if (operation === "update" || operation === "updateMany") {
    stampIstFields(model, args.data, "update");
    return;
  }
  if (operation === "upsert") {
    stampIstFields(model, args.create, "create");
    stampIstFields(model, args.update, "update");
  }
}

const prismaClientSingleton = () =>
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  }).$extends({
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (
            model &&
            ["create", "createMany", "update", "updateMany", "upsert"].includes(operation)
          ) {
            stampWritePayload(model, operation, args as Record<string, unknown>);
          }
          return query(args);
        },
      },
    },
  });

type PrismaExtended = ReturnType<typeof prismaClientSingleton>;

const globalForPrisma = globalThis as unknown as { prisma?: PrismaExtended };

export const prisma = globalForPrisma.prisma ?? prismaClientSingleton();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}