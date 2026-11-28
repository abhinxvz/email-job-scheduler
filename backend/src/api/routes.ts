import { Router } from 'express';
import {
  scheduleCampaign,
  getCampaigns,
  getHistory,
  getStats,
  cancelCampaignTask,
  slackAuthorize,
  slackCallback,
  slackStatus,
  authVerify,
  authMe,
} from './controllers';

export const apiRouter = Router();

apiRouter.post('/auth/verify', authVerify);
apiRouter.get('/auth/me', authMe);
apiRouter.post('/campaigns/schedule', scheduleCampaign);
apiRouter.get('/campaigns/scheduled', getCampaigns);
apiRouter.get('/campaigns/history', getHistory);
apiRouter.get('/campaigns/stats', getStats);
apiRouter.delete('/campaigns/:id', cancelCampaignTask);

// Slack OAuth Routes
apiRouter.get('/slack/status', slackStatus);
apiRouter.get('/slack/authorize', slackAuthorize);
apiRouter.get('/slack/callback', slackCallback);
