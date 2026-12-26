import { PrismaClient } from "@prisma/client";
import "dotenv/config";
import { withAudit } from "../audit/audit.extension.js";

// Every write made through this client is recorded in the audit log (core/audit).
const prismaClientSingleton = () => {
    return withAudit(new PrismaClient());
};

type PrismaClientSingleton = ReturnType<typeof prismaClientSingleton>;

const globalForPrisma = globalThis as unknown as {
    prisma: PrismaClientSingleton | undefined;
};

const prisma = globalForPrisma.prisma ?? prismaClientSingleton();

if (process.env.NODE_ENV !== "production") {
    globalForPrisma.prisma = prisma;
}

export default prisma;
