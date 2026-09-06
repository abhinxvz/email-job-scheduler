import { Request, Response } from 'express';
import { prisma } from '../infrastructure/prisma';
import { outreachQueue } from '../jobs/queue';
import { esClient, ES_INDEX_NAME } from '../infrastructure/elasticsearch';
import { systemLogger } from '../utils/logger';
import { env } from '../config/env';
import axios from 'axios';

async function getAccountFromReq(req: Request) {
  const authHeader = req.headers.authorization;
  if (!authHeader) return null;
  const token = authHeader.split(' ')[1];
  if (!token) return null;
  try {
    const payloadBase64 = token.split('.')[1];
    if (!payloadBase64) return null;
    const payload = JSON.parse(Buffer.from(payloadBase64, 'base64').toString());
    if (!payload.email) return null;
    return await prisma.account.findUnique({ where: { email: payload.email } });
  } catch (err) {
    return null;
  }
}

export async function authVerify(req: Request, res: Response) {
  try {
    const { token, userInfo } = req.body;
    if (!token || !userInfo) {
      return res.status(400).json({ error: 'Token and userInfo are required' });
    }
    
    // In a real app, you would verify the Google JWT here using google-auth-library
    // For now, we trust the frontend and ensure the account exists in DB
    
    let account = await prisma.account.findUnique({
      where: { email: userInfo.email }
    });
    
    if (!account) {
      account = await prisma.account.create({
        data: {
          id: userInfo.sub || Date.now().toString(),
          email: userInfo.email,
          fullName: userInfo.name || userInfo.email.split('@')[0],
          profilePicture: userInfo.picture
        }
      });
    }
    
    // Map to frontend expected shape
    const mappedUser = {
      id: account.id,
      email: account.email,
      name: account.fullName,
      avatar: account.profilePicture
    };
    
    // Return a dummy session token or JWT (using the google token for simplicity in demo)
    res.json({ token, user: mappedUser });
  } catch (error: any) {
    systemLogger.error('Auth verification error:', error);
    res.status(500).json({ error: 'Internal server error during auth' });
  }
}

export async function authMe(req: Request, res: Response) {
  try {
    const account = await getAccountFromReq(req);
    if (!account) return res.status(401).json({ error: 'Unauthorized' });

    const mappedUser = {
      id: account.id,
      email: account.email,
      name: account.fullName,
      avatar: account.profilePicture
    };

    res.json(mappedUser);
  } catch (error: any) {
    systemLogger.error({ error }, 'authMe error');
    res.status(401).json({ error: 'Invalid token' });
  }
}

export async function scheduleCampaign(req: Request, res: Response) {
  try {
    const account = await getAccountFromReq(req);
    if (!account) return res.status(401).json({ error: 'Unauthorized' });
    const accountId = account.id;

    const { recipientEmails, subject, body, startTime, delayBetweenEmails, hourlyLimit, senderEmail } = req.body;

    // Validate inputs
    if (!recipientEmails || !Array.isArray(recipientEmails) || recipientEmails.length === 0) {
      return res.status(400).json({ error: 'Valid recipientEmails array is required' });
    }

    const start = new Date(startTime).getTime();
    let delayAccumulator = 0;

    const tasks = [];
    
    // Process scheduling
    for (let i = 0; i < recipientEmails.length; i++) {
      const email = recipientEmails[i];
      const executeAt = new Date(start + delayAccumulator);
      
      const task = await prisma.outreachTask.create({
        data: {
          accountId,
          targetEmail: email,
          messageSubject: subject,
          messageBody: body,
          executeAt,
          senderIdentity: senderEmail,
          status: 'QUEUED'
        }
      });

      // Add to BullMQ with specific delay
      const delayMs = executeAt.getTime() - Date.now();
      const job = await outreachQueue.add('send-email', {
        taskId: task.id,
        accountId,
        targetEmail: email,
        messageSubject: subject,
        messageBody: body,
        senderIdentity: senderEmail,
        hourlyLimit,
      }, {
        delay: delayMs > 0 ? delayMs : 0,
        jobId: `outreach-${task.id}`
      });

      await prisma.outreachTask.update({
        where: { id: task.id },
        data: { bullmqJobId: job.id }
      });

      // Index in ES (non-blocking and resilient if ES is not running)
      esClient.index({
        index: ES_INDEX_NAME,
        id: task.id,
        body: {
          accountId,
          targetEmail: email,
          messageSubject: subject,
          status: 'QUEUED',
          executeAt,
          createdAt: task.createdAt
        }
      }).catch((err: any) => {
        systemLogger.warn({ err: err?.message || err }, 'Elasticsearch indexing skipped (ES unavailable)');
      });

      tasks.push(task);
      delayAccumulator += (delayBetweenEmails || 2000);
    }

    res.status(201).json({ message: 'Campaign scheduled successfully', totalTasks: tasks.length });
  } catch (error: any) {
    systemLogger.error({ error }, 'Error scheduling campaign');
    require('fs').writeFileSync('debug_error.txt', String(error) + '\n' + JSON.stringify(error, null, 2) + '\n' + (error.stack || ''));
    res.status(500).json({ error: 'Internal server error' });
  }
}

async function reconcileTasksForAccount(accountId: string) {
  try {
    const pastTasks = await prisma.outreachTask.findMany({
      where: {
        accountId,
        status: { in: ['QUEUED', 'IN_PROGRESS'] },
        executeAt: { lte: new Date() }
      }
    });

    for (const task of pastTasks) {
      const jobId = task.bullmqJobId || `outreach-${task.id}`;
      let markDelivered = false;
      try {
        const job = await outreachQueue.getJob(jobId);
        if (job) {
          const state = await job.getState();
          if (state === 'completed') {
            markDelivered = true;
          } else if (state === 'failed') {
            await prisma.outreachTask.update({
              where: { id: task.id },
              data: { status: 'FAILED', failureReason: job.failedReason || 'Delivery failed' }
            });
            continue;
          }
        } else {
          // If the job is no longer in BullMQ queue (already completed and cleaned up)
          // or was already picked up/processed
          if (task.status === 'IN_PROGRESS' || new Date(task.executeAt).getTime() < Date.now() - 5000) {
            markDelivered = true;
          }
        }
      } catch (e) {
        if (task.status === 'IN_PROGRESS' || new Date(task.executeAt).getTime() < Date.now() - 5000) {
          markDelivered = true;
        }
      }

      if (markDelivered) {
        await prisma.outreachTask.update({
          where: { id: task.id },
          data: {
            status: 'DELIVERED',
            completedAt: task.completedAt || new Date(task.executeAt)
          }
        });
      }
    }
  } catch (err) {
    systemLogger.warn({ err }, 'Task reconciliation encountered an issue');
  }
}

export async function getCampaigns(req: Request, res: Response) {
  try {
    const account = await getAccountFromReq(req);
    if (!account) return res.status(401).json({ error: 'Unauthorized' });

    // Auto-reconcile tasks that have executed
    await reconcileTasksForAccount(account.id);

    const tasks = await prisma.outreachTask.findMany({
      where: { 
        accountId: account.id,
        status: { in: ['QUEUED', 'IN_PROGRESS', 'DELAYED_LIMIT'] } 
      },
      orderBy: { executeAt: 'asc' }
    });
    
    // Map to frontend expected format
    const formatted = tasks.map((t: any) => ({
      id: t.id,
      recipientEmail: t.targetEmail,
      subject: t.messageSubject,
      scheduledFor: t.executeAt,
      status: t.status === 'QUEUED' ? 'SCHEDULED' : (t.status === 'IN_PROGRESS' ? 'PROCESSING' : 'RATE_LIMITED'),
      createdAt: t.createdAt
    }));
    
    res.json(formatted);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch campaigns' });
  }
}

export async function getHistory(req: Request, res: Response) {
  try {
    const account = await getAccountFromReq(req);
    if (!account) return res.status(401).json({ error: 'Unauthorized' });

    // Auto-reconcile tasks that have executed
    await reconcileTasksForAccount(account.id);

    const tasks = await prisma.outreachTask.findMany({
      where: { 
        accountId: account.id,
        status: { in: ['DELIVERED', 'FAILED'] } 
      },
      orderBy: { completedAt: 'desc' }
    });
    
    const formatted = tasks.map((t: any) => ({
      id: t.id,
      recipientEmail: t.targetEmail,
      subject: t.messageSubject,
      sentAt: t.completedAt,
      status: t.status === 'DELIVERED' ? 'SENT' : 'FAILED',
      errorMessage: t.failureReason
    }));

    res.json(formatted);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch history' });
  }
}

export async function slackAuthorize(req: Request, res: Response) {
  try {
    const { accountId } = req.query;
    if (!accountId) {
      return res.status(400).send('accountId is required');
    }

    const clientId = env.SLACK_CLIENT_ID;
    if (!clientId) {
      return res.status(500).send('Slack is not configured on this server');
    }

    const scopes = 'incoming-webhook';
    const redirectUri = `http://localhost:3001/v1/slack/callback`;
    const authUrl = `https://slack.com/oauth/v2/authorize?client_id=${clientId}&scope=${scopes}&redirect_uri=${redirectUri}&state=${accountId}`;
    
    res.redirect(authUrl);
  } catch (error) {
    systemLogger.error({ error }, 'Failed to initiate Slack authorize');
    res.status(500).send('Internal Server Error');
  }
}

export async function slackCallback(req: Request, res: Response) {
  try {
    const { code, state: accountId, error } = req.query;
    
    if (error) {
      systemLogger.error(`Slack OAuth error: ${error}`);
      return res.redirect(`${env.FRONTEND_URL}/dashboard?slackError=${error}`);
    }

    if (!code || !accountId) {
      return res.status(400).send('Missing code or state from Slack');
    }

    const response = await axios.post(
      'https://slack.com/api/oauth.v2.access',
      new URLSearchParams({
        client_id: env.SLACK_CLIENT_ID || '',
        client_secret: env.SLACK_CLIENT_SECRET || '',
        code: code as string,
        redirect_uri: `http://localhost:3001/v1/slack/callback`,
      }),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      }
    );

    if (!response.data.ok) {
      systemLogger.error(response.data, 'Slack token exchange failed');
      return res.redirect(`${env.FRONTEND_URL}/dashboard?slackError=token_exchange_failed`);
    }

    const webhookUrl = response.data.incoming_webhook?.url;
    if (!webhookUrl) {
      systemLogger.error('No incoming webhook returned from Slack');
      return res.redirect(`${env.FRONTEND_URL}/dashboard?slackError=no_webhook`);
    }

    // Save to DB
    await prisma.account.update({
      where: { id: accountId as string },
      data: {
        slackWebhookUrl: webhookUrl,
        slackConnectedAt: new Date(),
      },
    });

    systemLogger.info(`Slack connected successfully for account ${accountId}`);
    res.redirect(`${env.FRONTEND_URL}/dashboard?slackSuccess=1`);

  } catch (error: any) {
    systemLogger.error({ error: error.message }, 'Failed during Slack callback');
    res.redirect(`${env.FRONTEND_URL}/dashboard?slackError=internal_error`);
  }
}

