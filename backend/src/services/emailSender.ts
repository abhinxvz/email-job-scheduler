import nodemailer from 'nodemailer';
import { env } from '../config/env';
import { systemLogger } from '../utils/logger';

let transporter: nodemailer.Transporter;

async function getTransporter() {
  if (transporter) return transporter;

  if (env.ETHEREAL_USER && env.ETHEREAL_PASS) {
    transporter = nodemailer.createTransport({
      host: 'smtp.ethereal.email',
      port: 587,
      auth: {
        user: env.ETHEREAL_USER,
        pass: env.ETHEREAL_PASS,
      },
    });
  } else {
    const testAccount = await nodemailer.createTestAccount();
    transporter = nodemailer.createTransport({
      host: 'smtp.ethereal.email',
      port: 587,
      secure: false,
      auth: {
        user: testAccount.user,
        pass: testAccount.pass,
      },
    });
    systemLogger.info(`Created Ethereal test account: ${testAccount.user}`);
  }
  return transporter;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatInlineMarkdown(line: string): string {
  // Preserve explicit <u>...</u> tags from the compose toolbar while escaping everything else
  const placeholders: string[] = [];
  const withPlaceholders = line.replace(/<u>([\s\S]*?)<\/u>/gi, (_match, inner) => {
    const idx = placeholders.length;
    placeholders.push(`<u>${escapeHtml(inner)}</u>`);
    return `__UNDERLINE_${idx}__`;
  });

  let html = escapeHtml(withPlaceholders);

  // Links: [text](https://...)
  html = html.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_m, label, url) => {
    return `<a href="${url}" target="_blank" rel="noopener noreferrer" style="color:#16a34a;text-decoration:underline;">${label}</a>`;
  });

  // Bold: **text**
  html = html.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');

  // Italic: *text*
  html = html.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');

  // Restore underline placeholders
  placeholders.forEach((tag, idx) => {
    html = html.replace(`__UNDERLINE_${idx}__`, tag);
  });

  return html;
}

export function renderEmailHtml(body: string): string {
  const lines = body.replace(/\r\n/g, '\n').split('\n');
  const blocks: string[] = [];
  let inUl = false;
  let inOl = false;

  const closeLists = () => {
    if (inUl) {
      blocks.push('</ul>');
      inUl = false;
    }
    if (inOl) {
      blocks.push('</ol>');
      inOl = false;
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (!trimmed) {
      closeLists();
      continue;
    }

    if (trimmed.startsWith('### ')) {
      closeLists();
      blocks.push(`<h3 style="margin:16px 0 8px;font-size:18px;font-weight:700;">${formatInlineMarkdown(trimmed.slice(4))}</h3>`);
    } else if (trimmed.startsWith('- ')) {
      if (inOl) {
        blocks.push('</ol>');
        inOl = false;
      }
      if (!inUl) {
        blocks.push('<ul style="margin:8px 0;padding-left:20px;">');
        inUl = true;
      }
      blocks.push(`<li>${formatInlineMarkdown(trimmed.slice(2))}</li>`);
    } else if (/^\d+\.\s+/.test(trimmed)) {
      if (inUl) {
        blocks.push('</ul>');
        inUl = false;
      }
      if (!inOl) {
        blocks.push('<ol style="margin:8px 0;padding-left:20px;">');
        inOl = true;
      }
      blocks.push(`<li>${formatInlineMarkdown(trimmed.replace(/^\d+\.\s+/, ''))}</li>`);
    } else {
      closeLists();
      blocks.push(`<p style="margin:0 0 12px;line-height:1.6;">${formatInlineMarkdown(rawLine)}</p>`);
    }
  }

  closeLists();

  return `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111827;font-size:15px;">${blocks.join('')}</div>`;
}

export async function sendEmail(to: string, subject: string, body: string, from: string) {
  try {
    const mailer = await getTransporter();
    const html = renderEmailHtml(body);
    const info = await mailer.sendMail({
      from,
      to,
      subject,
      text: body,
      html,
    });
    systemLogger.info(`Email sent to ${to}: ${info.messageId}`);
    systemLogger.info(`Preview URL: ${nodemailer.getTestMessageUrl(info)}`);
    return { success: true, messageId: info.messageId };
  } catch (error: any) {
    systemLogger.error(`Failed to send email to ${to}:`, error);
    throw new Error(`SMTP Error: ${error.message}`);
  }
}
