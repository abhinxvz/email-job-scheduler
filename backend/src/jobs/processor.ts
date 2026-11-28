import { Job } from 'bullmq';
import { prisma } from '../infrastructure/prisma';
import { checkRateLimitAndNotify } from '../services/rateLimiter';
import { sendEmail } from '../services/emailSender';
import { systemLogger } from '../utils/logger';
import { esClient, ES_INDEX_NAME } from '../infrastructure/elasticsearch';

export async function processOutreachJob(job: Job) {
  const { taskId, accountId, targetEmail, messageSubject, messageBody, senderIdentity, hourlyLimit } = job.data;

  // 0. Idempotency & existence check
  const task = await prisma.outreachTask.findUnique({ where: { id: taskId } });
  if (!task) {
    systemLogger.warn(`Task ${taskId} no longer exists in DB. Skipping.`);
    return;
  }
  if (task.status === 'DELIVERED') {
    systemLogger.info(`Task ${taskId} was already delivered. Skipping duplicate execution.`);
    return;
  }

  // 1. Check Rate Limit
  const canSend = await checkRateLimitAndNotify(accountId, senderIdentity, hourlyLimit || 200);

  if (!canSend) {
    systemLogger.info(`Task ${taskId} rate limited. Delaying to next hour.`);
    await prisma.outreachTask.update({
      where: { id: taskId },
      data: { status: 'DELAYED_LIMIT', failureReason: null },
    });

    esClient.update({
      index: ES_INDEX_NAME,
      id: taskId,
      doc: { status: 'DELAYED_LIMIT' },
    }).catch(() => {});

    throw new Error('RATE_LIMIT_EXCEEDED');
  }

  // 2. Mark as IN_PROGRESS
  await prisma.outreachTask.update({
    where: { id: taskId },
    data: { status: 'IN_PROGRESS', failureReason: null },
  });

  // 3. Send Email and mark as DELIVERED
  await sendEmail(targetEmail, messageSubject, messageBody, senderIdentity);

  await prisma.outreachTask.update({
    where: { id: taskId },
    data: { status: 'DELIVERED', completedAt: new Date(), failureReason: null },
  });

  esClient.update({
    index: ES_INDEX_NAME,
    id: taskId,
    doc: { status: 'DELIVERED' },
  }).catch(() => {});

  systemLogger.info(`Task ${taskId} delivered and status updated to DELIVERED`);
}
