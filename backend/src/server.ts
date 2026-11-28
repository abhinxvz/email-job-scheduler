import express from 'express';
import cors from 'cors';
import { env } from './config/env';
import { apiRouter } from './api/routes';
import { initializeWorker } from './jobs/worker';
import { initializeElasticsearch } from './infrastructure/elasticsearch';
import { systemLogger } from './utils/logger';
import { createBullBoard } from '@bull-board/api';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { ExpressAdapter } from '@bull-board/express';
import { outreachQueue } from './jobs/queue';

const app = express();
app.set('trust proxy', 1);

app.use(cors({
  origin: env.FRONTEND_URL ? [env.FRONTEND_URL, 'http://localhost:3000'] : 'http://localhost:3000',
  credentials: true,
}));

app.use(express.json());

// BullMQ Dashboard Setup
const serverAdapter = new ExpressAdapter();
serverAdapter.setBasePath('/admin/queues');
createBullBoard({
  queues: [new BullMQAdapter(outreachQueue)],
  serverAdapter: serverAdapter,
});
app.use('/admin/queues', serverAdapter.getRouter());

// Main API Router
app.use('/v1', apiRouter);

// Health check
app.get('/healthz', (req, res) => {
  res.status(200).json({ status: 'healthy', time: new Date() });
});

async function bootstrap() {
  try {
    initializeElasticsearch().catch(() => {});
    const worker = await initializeWorker();

    const server = app.listen(env.PORT, () => {
      systemLogger.info(`Outreach Service running on port ${env.PORT}`);
      systemLogger.info(`Worker concurrency set to: ${env.WORKER_CONCURRENCY}`);
    });

    const shutdown = async () => {
      systemLogger.info('Initiating graceful shutdown...');
      await worker.close();
      server.close(() => process.exit(0));
    };

    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);
  } catch (error) {
    systemLogger.error({ error }, 'Failed to start server');
    process.exit(1);
  }
}

bootstrap();
