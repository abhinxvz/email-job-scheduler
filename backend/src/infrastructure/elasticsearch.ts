import { Client } from '@elastic/elasticsearch';
import { env } from '../config/env';
import { systemLogger } from '../utils/logger';

export const esClient = new Client({
  node: env.ELASTICSEARCH_NODE,
});

export const ES_INDEX_NAME = 'outreach_tasks';

export async function initializeElasticsearch() {
  try {
    const indexExists = await esClient.indices.exists({ index: ES_INDEX_NAME });
    if (!indexExists) {
      await esClient.indices.create({
        index: ES_INDEX_NAME,
        body: {
          mappings: {
            properties: {
              accountId: { type: 'keyword' },
              targetEmail: { type: 'text' },
              messageSubject: { type: 'text' },
              status: { type: 'keyword' },
              executeAt: { type: 'date' },
              createdAt: { type: 'date' },
            }
          }
        }
      });
      systemLogger.info(`Elasticsearch index '${ES_INDEX_NAME}' created.`);
    } else {
      systemLogger.info(`Elasticsearch index '${ES_INDEX_NAME}' already exists.`);
    }
  } catch (error) {
    systemLogger.error({ err: error }, 'Elasticsearch initialization failed');
  }
}
