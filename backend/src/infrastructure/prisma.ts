import { PrismaClient } from '@prisma/client';
import { systemLogger } from '../utils/logger';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

export const prisma = globalForPrisma.prisma ?? new PrismaClient({
  log: ['error', 'warn'],
});

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

prisma.$connect()
  .then(() => systemLogger.info('Connected to PostgreSQL via Prisma'))
  .catch((err: any) => systemLogger.error({ err }, 'Prisma connection error'));
