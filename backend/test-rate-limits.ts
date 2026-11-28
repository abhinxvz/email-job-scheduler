import { checkRateLimitAndNotify } from './src/services/rateLimiter';
import { prisma } from './src/infrastructure/prisma';
import { redisConnection } from './src/infrastructure/redis';
import { systemLogger } from './src/utils/logger';

async function testRateLimit() {
  try {
    // 1. Create or get an account
    let account = await prisma.account.findFirst();
    
    if (!account) {
      account = await prisma.account.create({
        data: {
          email: 'test@example.com',
          fullName: 'Test User'
        }
      });
      console.log('Created test account:', account.id);
    } else {
      console.log('Using existing account:', account.id);
    }

    if (process.env.TEST_SLACK_WEBHOOK_URL) {
      await prisma.account.update({
        where: { id: account.id },
        data: { slackWebhookUrl: process.env.TEST_SLACK_WEBHOOK_URL }
      });
      console.log('Set Slack Webhook URL from TEST_SLACK_WEBHOOK_URL.');
    }

    // 3. Clear existing rate limit in Redis for a clean test
    const currentHour = new Date().toISOString().substring(0, 13);
    const senderEmail = 'sender@test.com';
    const redisKey = `ratelimit:${account.id}:${senderEmail}:${currentHour}`;
    await redisConnection.del(redisKey);
    console.log('Cleared existing Redis rate limit key:', redisKey);

    // 4. Test the limits (Let's set limit to 3 for testing)
    const MAX_PER_HOUR = 3;
    console.log(`\nTesting limits with MAX_PER_HOUR = ${MAX_PER_HOUR}...`);

    for (let i = 1; i <= 5; i++) {
      const allowed = await checkRateLimitAndNotify(account.id, senderEmail, MAX_PER_HOUR);
      console.log(`Attempt ${i}: Allowed? ${allowed}`);
      
      if (!allowed) {
        console.log(`--> Rate limit exceeded on attempt ${i}`);
      }
    }

    console.log('\nTest completed successfully. Check the logger output above for the Slack notification.');
  } catch (error) {
    console.error('Test failed:', error);
  } finally {
    await prisma.$disconnect();
    redisConnection.disconnect();
  }
}

testRateLimit();
