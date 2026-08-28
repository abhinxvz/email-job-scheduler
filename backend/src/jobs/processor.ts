import { Job } from 'bullmq';
import { prisma } from '../infrastructure/prisma';
import { checkRateLimitAndNotify } from '../services/rateLimiter';
import { sendEmail } from '../services/emailSender';
import { systemLogger } from '../utils/logger';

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
    const delayMs = nextHour.getTime() - now.getTime();
    
    // Update status
    await prisma.outreachTask.update({
      where: { id: taskId },
      data: { status: 'DELAYED_LIMIT' }
    });

    // Throw error so BullMQ moves it to delayed state using backoff/retry,
    // or we can explicitly delay the job. BullMQ's moveToDelayed requires Pro version,
    // so we can use exponential backoff, or we just throw and let it retry.
    // A better approach is to throw a specific error and configure custom backoff.
    throw new Error('RATE_LIMIT_EXCEEDED');
  }

  // 2. Mark as IN_PROGRESS
  await prisma.outreachTask.update({
    where: { id: taskId },
    data: { status: 'IN_PROGRESS' }
  });

  // 3. Send Email
  await sendEmail(targetEmail, messageSubject, messageBody, senderIdentity);
}
