import { Worker, Job } from 'bullmq';
import { redisConnection } from '../infrastructure/redis';
import { OUTREACH_QUEUE_NAME } from './queue';
import { env } from '../config/env';
import { systemLogger } from '../utils/logger';
import { processOutreachJob } from './processor';
import { prisma } from '../infrastructure/prisma';
import { esClient, ES_INDEX_NAME } from '../infrastructure/elasticsearch';

export async function initializeWorker() {
  const worker = new Worker(
    OUTREACH_QUEUE_NAME,
    async (job: Job) => {
      systemLogger.info(`Processing job ${job.id} for task ${job.data.taskId}`);
      await processOutreachJob(job);
    },
    {
      connection: redisConnection,
      concurrency: parseInt(env.WORKER_CONCURRENCY, 10) || 5,
      settings: {
        backoffStrategy: (attemptsMade: number, _type: string | undefined, err: Error | undefined) => {
          if (err && err.message === 'RATE_LIMIT_EXCEEDED') {
            const now = new Date();
            const nextHour = new Date(now);
            nextHour.setHours(now.getHours() + 1, 0, 0, 0);
            return Math.max(nextHour.getTime() - now.getTime(), 1000);
          }
          return Math.min(Math.pow(2, attemptsMade) * 5000, 60000);
        },
      },
    }
  );

  worker.on('completed', async (job) => {
    systemLogger.info(`Job ${job.id} completed successfully`);
    if (job.data.taskId) {
      const existing = await prisma.outreachTask.findUnique({ where: { id: job.data.taskId } });
      if (existing && existing.status !== 'DELIVERED') {
        await prisma.outreachTask.update({
          where: { id: job.data.taskId },
          data: { status: 'DELIVERED', completedAt: new Date(), failureReason: null },
        });
        await esClient.update({
          index: ES_INDEX_NAME,
          id: existing.id,
          doc: { status: 'DELIVERED' },
        }).catch((err: any) => {
          if (err.meta?.statusCode !== 404) systemLogger.error({ err }, 'ES update failed');
        });
      }
    }
  });

  worker.on('failed', async (job, err) => {
    const isRateLimited = err.message === 'RATE_LIMIT_EXCEEDED';
    const maxAttempts = job?.opts?.attempts ?? 1;
    const attemptsExhausted = (job?.attemptsMade ?? 0) >= maxAttempts;

    if (isRateLimited && !attemptsExhausted) {
      systemLogger.info(`Job ${job?.id} rate limited (attempt ${job?.attemptsMade}/${maxAttempts}); waiting for next hour window.`);
      return;
    }

    systemLogger.error(`Job ${job?.id} failed (attempt ${job?.attemptsMade}/${maxAttempts}): ${err.message}`);

    if (!attemptsExhausted) {
      // Keep as QUEUED / IN_PROGRESS while BullMQ schedules retry
      return;
    }

    if (job?.data?.taskId) {
      const existing = await prisma.outreachTask.findUnique({ where: { id: job.data.taskId } });
      if (!existing) return;

      await prisma.outreachTask.update({
        where: { id: job.data.taskId },
        data: { status: 'FAILED', failureReason: err.message, completedAt: new Date() },
      });
      await esClient.update({
        index: ES_INDEX_NAME,
        id: existing.id,
        doc: { status: 'FAILED' },
      }).catch((esErr: any) => {
        if (esErr.meta?.statusCode !== 404) systemLogger.error({ err: esErr }, 'ES update failed');
      });
    }
  });

  return worker;
}
