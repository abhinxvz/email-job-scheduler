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
      concurrency: parseInt(env.WORKER_CONCURRENCY, 10),
      settings: {
        backoffStrategy: (attemptsMade: number, type: string | undefined, err: Error | undefined) => {
          if (err && err.message === 'RATE_LIMIT_EXCEEDED') {
            const now = new Date();
            const nextHour = new Date(now);
            nextHour.setHours(now.getHours() + 1, 0, 0, 0);
            return nextHour.getTime() - now.getTime();
          }
          return Math.min(Math.pow(2, attemptsMade) * 5000, 60000);
        }
      }
    }
  );

  worker.on('completed', async (job) => {
    systemLogger.info(`Job ${job.id} completed successfully`);
    // Update DB status to DELIVERED
    if (job.data.taskId) {
      const task = await prisma.outreachTask.update({
        where: { id: job.data.taskId },
        data: { status: 'DELIVERED', completedAt: new Date() },
      });
      // Sync to ES
      await esClient.update({
        index: ES_INDEX_NAME,
        id: task.id,
        doc: { status: 'DELIVERED' }
      }).catch((err: any) => {
        if (err.meta?.statusCode !== 404) systemLogger.error({ err }, 'ES update failed');
      });
    }
  });

  worker.on('failed', async (job, err) => {
    systemLogger.error(`Job ${job?.id} failed with error: ${err.message}`);
    // If it's a rate limit error, we might have delayed it in the processor. 
    // Wait, if it fails completely, mark it as FAILED
    if (job?.data?.taskId) {
      const task = await prisma.outreachTask.update({
        where: { id: job.data.taskId },
        data: { status: 'FAILED', failureReason: err.message },
      });
      await esClient.update({
        index: ES_INDEX_NAME,
        id: task.id,
        doc: { status: 'FAILED' }
      }).catch((err: any) => {
        if (err.meta?.statusCode !== 404) systemLogger.error({ err }, 'ES update failed');
      });
    }
  });

  return worker;
}
