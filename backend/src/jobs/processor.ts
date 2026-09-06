import { Job } from 'bullmq';
import { prisma } from '../infrastructure/prisma';
import { checkRateLimitAndNotify } from '../services/rateLimiter';
import { sendEmail } from '../services/emailSender';
import { systemLogger } from '../utils/logger';
import { esClient, ES_INDEX_NAME } from '../infrastructure/elasticsearch';

export async function processOutreachJob(job: Job) {
  const { taskId, accountId, targetEmail, messageSubject, messageBody, senderIdentity, hourlyLimit } = job.data;

  // 0. Idempotency Check
  const task = await prisma.outreachTask.findUnique({ where: { id: taskId } });
  if (task?.status === 'DELIVERED') {
    systemLogger.info(`Task ${taskId} was already delivered. Skipping duplicate execution.`);
    return;
  }

  // 1. Check Rate Limit
  const canSend = await checkRateLimitAndNotify(accountId, senderIdentity, hourlyLimit || 200);
  
  if (!canSend) {
    systemLogger.info(`Task ${taskId} rate limited. Delaying to next hour.`);
    // Calculate ms until next hour starts
    const now = new Date();
    const nextHour = new Date(now);
    nextHour.setHours(now.getHours() + 1, 0, 0, 0);
    
    // Update status
    await prisma.outreachTask.update({
      where: { id: taskId },
      data: { status: 'DELAYED_LIMIT' }
    });

    throw new Error('RATE_LIMIT_EXCEEDED');
  }

  // 2. Mark as IN_PROGRESS
  await prisma.outreachTask.update({
    where: { id: taskId },
    data: { status: 'IN_PROGRESS' }
  });

  // 3. Send Email and immediately mark as DELIVERED
  try {
    await sendEmail(targetEmail, messageSubject, messageBody, senderIdentity);

    await prisma.outreachTask.update({
      where: { id: taskId },
      data: { status: 'DELIVERED', completedAt: new Date() }
    });

    // Non-blocking ES sync
    esClient.update({
      index: ES_INDEX_NAME,
      id: taskId,
      doc: { status: 'DELIVERED' }
    }).catch(() => {});

    systemLogger.info(`Task ${taskId} delivered and status updated to DELIVERED`);
  } catch (error: any) {
    systemLogger.error({ error: error.message, taskId }, `Failed to send email for task ${taskId}`);
    await prisma.outreachTask.update({
      where: { id: taskId },
      data: { status: 'FAILED', failureReason: error.message }
    });
    throw error;
  }
}
