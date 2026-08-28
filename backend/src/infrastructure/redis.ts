import Redis from 'ioredis';
import { env } from '../config/env';
import { systemLogger } from '../utils/logger';

export const redisConnection = new Redis({
  host: env.REDIS_HOST,
  port: parseInt(env.REDIS_PORT, 10),
  maxRetriesPerRequest: null,
});

redisConnection.on('connect', () => {
  systemLogger.info('Connected to Redis');
});

redisConnection.on('error', (err: any) => {
  if (err.code === 'ECONNRESET') {
    systemLogger.debug('Redis connection reset by peer, ioredis will auto-reconnect');
    return;
  }
  systemLogger.error({ err }, 'Redis connection error');
});
