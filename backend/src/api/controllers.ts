import crypto from 'crypto';
import { Request, Response } from 'express';
import { prisma } from '../infrastructure/prisma';
import { outreachQueue } from '../jobs/queue';
import { esClient, ES_INDEX_NAME } from '../infrastructure/elasticsearch';
import { systemLogger } from '../utils/logger';
import { env } from '../config/env';
import axios from 'axios';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function getJwtSecret(): string {
  if (env.JWT_SECRET) return env.JWT_SECRET;
  // Derive deterministic dev fallback from DATABASE_URL so tokens stay verifiable across restarts
  return crypto.createHash('sha256').update(`email-scheduler:${env.DATABASE_URL}`).digest('hex');
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

function signSessionToken(payload: { sub: string; email: string }): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const body = base64UrlEncode(
    JSON.stringify({ ...payload, iat: now, exp: now + SESSION_TTL_SECONDS })
  );
  const sig = base64UrlEncode(
    crypto.createHmac('sha256', getJwtSecret()).update(`${header}.${body}`).digest()
  );
  return `${header}.${body}.${sig}`;
}

function verifySessionToken(token: string): { sub?: string; email?: string; exp?: number } | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [header, body, sig] = parts;
  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', getJwtSecret()).update(`${header}.${body}`).digest()
  );

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(base64UrlDecode(body));
    if (typeof parsed.exp === 'number' && parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function getBackendBaseUrl(req: Request): string {
  if (env.BACKEND_URL) return env.BACKEND_URL.replace(/\/+$/, '');
  const proto = req.headers['x-forwarded-proto']?.toString().split(',')[0] || req.protocol || 'http';
  const host = req.get('host') || `localhost:${env.PORT}`;
  return `${proto}://${host}`;
}

async function getAccountFromReq(req: Request) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  const payload = verifySessionToken(token);
  if (!payload?.email) return null;

  return prisma.account.findUnique({ where: { email: payload.email } });
}

export async function authVerify(req: Request, res: Response) {
  try {
    const { token, userInfo } = req.body as {
      token?: string;
      userInfo?: { sub?: string; email?: string; name?: string; picture?: string };
    };

    if (!token || !userInfo?.email) {
      return res.status(400).json({ error: 'Token and userInfo with email are required' });
    }

    let verifiedEmail = userInfo.email;
    let verifiedName = userInfo.name || userInfo.email.split('@')[0];
    let verifiedPicture = userInfo.picture;
    let verifiedSub = userInfo.sub;

    // Verify Google ID token with Google's tokeninfo endpoint when GOOGLE_CLIENT_ID is configured
    if (env.GOOGLE_CLIENT_ID) {
      try {
        const googleRes = await axios.get('https://oauth2.googleapis.com/tokeninfo', {
          params: { id_token: token },
          timeout: 5000,
        });
        const info = googleRes.data;
        if (info.aud !== env.GOOGLE_CLIENT_ID) {
          return res.status(401).json({ error: 'Invalid Google client audience' });
        }
        if (info.email_verified !== 'true' && info.email_verified !== true) {
          return res.status(401).json({ error: 'Google email is not verified' });
        }
        verifiedEmail = info.email;
        verifiedName = info.name || verifiedName;
        verifiedPicture = info.picture || verifiedPicture;
        verifiedSub = info.sub || verifiedSub;
      } catch (googleErr: any) {
        systemLogger.warn({ err: googleErr?.message }, 'Google token verification failed');
        return res.status(401).json({ error: 'Invalid or expired Google credential' });
      }
    }

    if (!EMAIL_REGEX.test(verifiedEmail)) {
      return res.status(400).json({ error: 'Valid email is required' });
    }

    let account = await prisma.account.findUnique({
      where: { email: verifiedEmail },
    });

    if (!account) {
      account = await prisma.account.create({
        data: {
          email: verifiedEmail,
          fullName: verifiedName,
          profilePicture: verifiedPicture,
          ssoId: verifiedSub || undefined,
        },
      });
    } else {
      account = await prisma.account.update({
        where: { id: account.id },
        data: {
          fullName: verifiedName || account.fullName,
          profilePicture: verifiedPicture ?? account.profilePicture,
          ...(verifiedSub && !account.ssoId ? { ssoId: verifiedSub } : {}),
        },
      });
    }

    const sessionToken = signSessionToken({ sub: account.id, email: account.email });

    res.json({
      token: sessionToken,
      user: {
        id: account.id,
        email: account.email,
        name: account.fullName,
        avatar: account.profilePicture,
      },
    });
  } catch (error: any) {
    systemLogger.error({ err: error?.message }, 'Auth verification error');
    res.status(500).json({ error: 'Internal server error during auth' });
  }
}

export async function authMe(req: Request, res: Response) {
  try {
    const account = await getAccountFromReq(req);
    if (!account) return res.status(401).json({ error: 'Unauthorized' });

    res.json({
      id: account.id,
      email: account.email,
      name: account.fullName,
      avatar: account.profilePicture,
    });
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

    const {
      recipientEmails,
      subject,
      body,
      startTime,
      delayBetweenEmails,
      hourlyLimit,
      senderEmail,
    } = req.body;

    if (!recipientEmails || !Array.isArray(recipientEmails) || recipientEmails.length === 0) {
      return res.status(400).json({ error: 'Valid recipientEmails array is required' });
    }

    const cleanedEmails = Array.from(
      new Set(
        recipientEmails
          .filter((e: unknown): e is string => typeof e === 'string')
          .map((e: string) => e.trim())
          .filter((e: string) => EMAIL_REGEX.test(e))
      )
    );

    if (cleanedEmails.length === 0) {
      return res.status(400).json({ error: 'At least one valid recipient email is required' });
    }

    if (typeof subject !== 'string' || !subject.trim()) {
      return res.status(400).json({ error: 'Subject is required' });
    }

    if (typeof body !== 'string' || !body.trim()) {
      return res.status(400).json({ error: 'Email body is required' });
    }

    const effectiveSender =
      typeof senderEmail === 'string' && EMAIL_REGEX.test(senderEmail.trim())
        ? senderEmail.trim()
        : account.email;

    const parsedStart = startTime ? new Date(startTime).getTime() : Date.now();
    if (!Number.isFinite(parsedStart)) {
      return res.status(400).json({ error: 'Invalid startTime value' });
    }

    const parsedDelay = Number(delayBetweenEmails);
    const stepDelayMs = Number.isFinite(parsedDelay) && parsedDelay >= 0 ? Math.floor(parsedDelay) : 2000;

    const parsedLimit = Number(hourlyLimit);
    const effectiveHourlyLimit = Number.isFinite(parsedLimit) && parsedLimit >= 1 ? Math.floor(parsedLimit) : 200;

    let delayAccumulator = 0;
    const tasks = [];

    for (const email of cleanedEmails) {
      const executeAt = new Date(parsedStart + delayAccumulator);

      const task = await prisma.outreachTask.create({
        data: {
          accountId,
          targetEmail: email,
          messageSubject: subject.trim(),
          messageBody: body,
          executeAt,
          senderIdentity: effectiveSender,
          status: 'QUEUED',
        },
      });

      const delayMs = executeAt.getTime() - Date.now();
      const job = await outreachQueue.add(
        'send-email',
        {
          taskId: task.id,
          accountId,
          targetEmail: email,
          messageSubject: subject.trim(),
          messageBody: body,
          senderIdentity: effectiveSender,
          hourlyLimit: effectiveHourlyLimit,
        },
        {
          delay: delayMs > 0 ? delayMs : 0,
          jobId: `outreach-${task.id}`,
        }
      );

      await prisma.outreachTask.update({
        where: { id: task.id },
        data: { bullmqJobId: job.id },
      });

      esClient
        .index({
          index: ES_INDEX_NAME,
          id: task.id,
          document: {
            accountId,
            targetEmail: email,
            messageSubject: subject.trim(),
            status: 'QUEUED',
            executeAt,
            createdAt: task.createdAt,
          },
        })
        .catch((err: any) => {
          systemLogger.warn({ err: err?.message || err }, 'Elasticsearch indexing skipped (ES unavailable)');
        });

      tasks.push(task);
      delayAccumulator += stepDelayMs;
    }

    res.status(201).json({ message: 'Campaign scheduled successfully', totalTasks: tasks.length });
  } catch (error: any) {
    systemLogger.error({ err: error?.message }, 'Error scheduling campaign');
    res.status(500).json({ error: 'Internal server error' });
  }
}

async function reconcileTasksForAccount(accountId: string) {
  try {
    const pastTasks = await prisma.outreachTask.findMany({
      where: {
        accountId,
        status: { in: ['QUEUED', 'IN_PROGRESS'] },
        executeAt: { lte: new Date() },
      },
    });

    for (const task of pastTasks) {
      const jobId = task.bullmqJobId || `outreach-${task.id}`;
      try {
        const job = await outreachQueue.getJob(jobId);
        if (!job) continue;

        const state = await job.getState();
        if (state === 'completed') {
          await prisma.outreachTask.update({
            where: { id: task.id },
            data: {
              status: 'DELIVERED',
              completedAt: task.completedAt || new Date(),
              failureReason: null,
            },
          });
        } else if (state === 'failed') {
          await prisma.outreachTask.update({
            where: { id: task.id },
            data: {
              status: 'FAILED',
              failureReason: job.failedReason || 'Delivery failed',
              completedAt: task.completedAt || new Date(),
            },
          });
        }
      } catch {
        // Never mark unsent jobs as DELIVERED if Redis/BullMQ lookup fails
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

    await reconcileTasksForAccount(account.id);

    const tasks = await prisma.outreachTask.findMany({
      where: {
        accountId: account.id,
        status: { in: ['QUEUED', 'IN_PROGRESS', 'DELAYED_LIMIT'] },
      },
      orderBy: { executeAt: 'asc' },
    });

    const formatted = tasks.map((t) => ({
      id: t.id,
      recipientEmail: t.targetEmail,
      senderEmail: t.senderIdentity,
      subject: t.messageSubject,
      body: t.messageBody,
      scheduledFor: t.executeAt,
      status:
        t.status === 'QUEUED'
          ? 'SCHEDULED'
          : t.status === 'IN_PROGRESS'
          ? 'PROCESSING'
          : 'RATE_LIMITED',
      createdAt: t.createdAt,
    }));

    res.json(formatted);
  } catch {
    res.status(500).json({ error: 'Failed to fetch campaigns' });
  }
}

export async function getHistory(req: Request, res: Response) {
  try {
    const account = await getAccountFromReq(req);
    if (!account) return res.status(401).json({ error: 'Unauthorized' });

    await reconcileTasksForAccount(account.id);

    const tasks = await prisma.outreachTask.findMany({
      where: {
        accountId: account.id,
        status: { in: ['DELIVERED', 'FAILED'] },
      },
      orderBy: { completedAt: 'desc' },
    });

    const formatted = tasks.map((t) => ({
      id: t.id,
      recipientEmail: t.targetEmail,
      senderEmail: t.senderIdentity,
      subject: t.messageSubject,
      body: t.messageBody,
      sentAt: t.completedAt,
      status: t.status === 'DELIVERED' ? 'SENT' : 'FAILED',
      errorMessage: t.failureReason,
      createdAt: t.createdAt,
    }));

    res.json(formatted);
  } catch {
    res.status(500).json({ error: 'Failed to fetch history' });
  }
}

export async function getStats(req: Request, res: Response) {
  try {
    const account = await getAccountFromReq(req);
    if (!account) return res.status(401).json({ error: 'Unauthorized' });

    const counts = await prisma.outreachTask.groupBy({
      by: ['status'],
      where: { accountId: account.id },
      _count: { _all: true },
    });

    const byStatus: Record<string, number> = {};
    for (const row of counts) {
      byStatus[row.status] = row._count._all;
    }

    const scheduled = byStatus.QUEUED || 0;
    const processing = byStatus.IN_PROGRESS || 0;
    const rateLimited = byStatus.DELAYED_LIMIT || 0;
    const sent = byStatus.DELIVERED || 0;
    const failed = byStatus.FAILED || 0;

    res.json({
      scheduled,
      processing,
      rateLimited,
      sent,
      failed,
      total: scheduled + processing + rateLimited + sent + failed,
    });
  } catch {
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
}

export async function cancelCampaignTask(req: Request, res: Response) {
  try {
    const account = await getAccountFromReq(req);
    if (!account) return res.status(401).json({ error: 'Unauthorized' });

    const { id } = req.params;
    const task = await prisma.outreachTask.findFirst({
      where: { id, accountId: account.id },
    });

    if (!task) {
      return res.status(404).json({ error: 'Scheduled email not found' });
    }

    if (task.status === 'DELIVERED') {
      return res.status(400).json({ error: 'Cannot cancel an already delivered email' });
    }

    const jobId = task.bullmqJobId || `outreach-${task.id}`;
    try {
      const job = await outreachQueue.getJob(jobId);
      if (job) {
        await job.remove();
      }
    } catch (err) {
      systemLogger.warn({ err, taskId: task.id }, 'Failed to remove BullMQ job on cancel');
    }

    await prisma.outreachTask.delete({ where: { id: task.id } });
    esClient.delete({ index: ES_INDEX_NAME, id: task.id }).catch(() => {});

    res.json({ message: 'Scheduled email cancelled' });
  } catch {
    res.status(500).json({ error: 'Failed to cancel scheduled email' });
  }
}

export async function slackStatus(req: Request, res: Response) {
  try {
    const account = await getAccountFromReq(req);
    if (!account) return res.status(401).json({ error: 'Unauthorized' });

    res.json({
      connected: Boolean(account.slackWebhookUrl),
      connectedAt: account.slackConnectedAt,
    });
  } catch {
    res.status(500).json({ error: 'Failed to fetch Slack status' });
  }
}

export async function slackAuthorize(req: Request, res: Response) {
  try {
    const { accountId } = req.query;
    if (!accountId || typeof accountId !== 'string') {
      return res.status(400).send('accountId is required');
    }

    const account = await prisma.account.findUnique({ where: { id: accountId } });
    if (!account) {
      return res.status(404).send('Account not found');
    }

    const clientId = env.SLACK_CLIENT_ID;
    if (!clientId) {
      return res.redirect(`${env.FRONTEND_URL}/dashboard?slackError=slack_not_configured`);
    }

    const scopes = 'incoming-webhook';
    const redirectUri = `${getBackendBaseUrl(req)}/v1/slack/callback`;
    const authUrl = `https://slack.com/oauth/v2/authorize?client_id=${encodeURIComponent(
      clientId
    )}&scope=${scopes}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${encodeURIComponent(accountId)}`;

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
      return res.redirect(`${env.FRONTEND_URL}/dashboard?slackError=${encodeURIComponent(String(error))}`);
    }

    if (!code || !accountId || typeof code !== 'string' || typeof accountId !== 'string') {
      return res.status(400).send('Missing code or state from Slack');
    }

    const redirectUri = `${getBackendBaseUrl(req)}/v1/slack/callback`;
    const response = await axios.post(
      'https://slack.com/api/oauth.v2.access',
      new URLSearchParams({
        client_id: env.SLACK_CLIENT_ID || '',
        client_secret: env.SLACK_CLIENT_SECRET || '',
        code,
        redirect_uri: redirectUri,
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

    await prisma.account.update({
      where: { id: accountId },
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
