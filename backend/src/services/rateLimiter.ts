import { redisConnection } from '../infrastructure/redis';
import { prisma } from '../infrastructure/prisma';
import { systemLogger } from '../utils/logger';
import axios from 'axios';

export async function checkRateLimitAndNotify(accountId: string, senderEmail: string, maxPerHour: number): Promise<boolean> {
  const currentHour = new Date().toISOString().substring(0, 13); // e.g., "2026-08-28T13"
  const redisKey = `ratelimit:${accountId}:${senderEmail}:${currentHour}`;
  
  const currentCount = await redisConnection.incr(redisKey);
  
  if (currentCount === 1) {
    // Set expiry for 2 hours to be safe
    await redisConnection.expire(redisKey, 7200);
  }

  if (currentCount > maxPerHour) {
    // If it's exactly one over the limit, trigger the Slack notification once per hour
    if (currentCount === maxPerHour + 1) {
      systemLogger.warn(`Rate limit hit for ${senderEmail}. Attempting to notify Slack.`);
      await notifySlack(accountId, senderEmail, maxPerHour);
    }
    return false; // Limit exceeded
  }
  
  return true; // OK to send
}

async function notifySlack(accountId: string, senderEmail: string, limit: number) {
  try {
    const account = await prisma.account.findUnique({
      where: { id: accountId }
    });

    if (account && account.slackWebhookUrl) {
      await axios.post(account.slackWebhookUrl, {
        text: `🚨 *Rate Limit Alert*\nYour sender \`${senderEmail}\` has hit the hourly limit of ${limit} emails.\nSubsequent emails will be delayed to the next hour window automatically.`
      });
      systemLogger.info(`Slack notification sent for account ${accountId}`);
    }
  } catch (error) {
    systemLogger.error({ err: error }, `Failed to send Slack notification for account ${accountId}`);
  }
}
