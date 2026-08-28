import { Router } from 'express';
import { scheduleCampaign, getCampaigns, getHistory, slackAuthorize, slackCallback, authVerify, authMe } from './controllers';

export const apiRouter = Router();

apiRouter.post('/auth/verify', authVerify);
apiRouter.get('/auth/me', authMe);
apiRouter.post('/campaigns/schedule', scheduleCampaign);
apiRouter.get('/campaigns/scheduled', getCampaigns);
apiRouter.get('/campaigns/history', getHistory);

// Slack OAuth Routes
apiRouter.get('/slack/authorize', slackAuthorize);
apiRouter.get('/slack/callback', slackCallback);
