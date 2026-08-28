import { Queue, QueueEvents } from 'bullmq';
import { redisConnection } from '../infrastructure/redis';

export const OUTREACH_QUEUE_NAME = 'OutreachCampaignQueue';

export const outreachQueue = new Queue(OUTREACH_QUEUE_NAME, {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 24,
    backoff: {
      type: 'customRateLimit',
    },
    removeOnComplete: true,
    removeOnFail: false,
  },
});

export const outreachQueueEvents = new QueueEvents(OUTREACH_QUEUE_NAME, {
  connection: redisConnection,
});
