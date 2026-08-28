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

export async function sendEmail(to: string, subject: string, html: string, from: string) {
  try {
    const mailer = await getTransporter();
    const info = await mailer.sendMail({
      from,
      to,
      subject,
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
