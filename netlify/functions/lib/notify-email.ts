// Email fallback for important alerts that reached no phone. It uses the mail
// providers the site already has (Resend over HTTPS first, then SMTP) and sends
// only to ADMIN_ALERT_EMAIL; without that variable the fallback stays off.
// nodemailer loads only when an email is actually sent: every function that
// raises alerts imports this file.

const readEnv = (name: string) => process.env[name]?.trim() || undefined;

export function alertEmailRecipient(): string | null {
  const to = readEnv('ADMIN_ALERT_EMAIL');
  return to && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) ? to : null;
}

function smtpConfig() {
  const host = readEnv('SMTP_HOST') || readEnv('POSTAL_SMTP_HOST') || readEnv('MAIL_HOST');
  const user = readEnv('SMTP_USER') || readEnv('POSTAL_SMTP_USER') || readEnv('MAIL_USER');
  const pass = process.env.SMTP_PASS || process.env.POSTAL_SMTP_PASS || process.env.MAIL_PASS;
  if (!host || !user || !pass) return null;
  const port = Number.parseInt(readEnv('SMTP_PORT') || '', 10) || 587;
  const secure = readEnv('SMTP_SECURE') ? readEnv('SMTP_SECURE') === 'true' : port === 465;
  return { host, port, secure, user, pass, from: readEnv('SMTP_FROM') || 'MatBoss <info@matboss.online>' };
}

/** True when a recipient and at least one mail provider are configured. */
export function emailFallbackConfigured(): boolean {
  return Boolean(alertEmailRecipient() && (readEnv('RESEND_API_KEY') || smtpConfig()));
}

export interface AlertEmail {
  subject: string;
  text: string;
}

/** Sends the alert email; returns which provider accepted it. Throws when none did. */
export async function sendAlertEmail(email: AlertEmail): Promise<'resend' | 'smtp'> {
  const to = alertEmailRecipient();
  if (!to) throw new Error('ADMIN_ALERT_EMAIL is not set');
  const subject = email.subject.slice(0, 200);
  let lastError: unknown = new Error('No mail provider is configured');

  const apiKey = readEnv('RESEND_API_KEY');
  if (apiKey) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: readEnv('RESEND_FROM') || readEnv('SMTP_FROM') || 'MatBoss <info@matboss.online>', to: [to], subject, text: email.text }),
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) return 'resend';
      lastError = new Error(`Resend ${res.status}`);
    } catch (error) {
      lastError = error;
    }
  }

  const smtp = smtpConfig();
  if (smtp) {
    const nodemailer = await import('nodemailer');
    const transporter = nodemailer.createTransport({
      host: smtp.host, port: smtp.port, secure: smtp.secure, auth: { user: smtp.user, pass: smtp.pass },
      connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000,
    });
    await transporter.sendMail({ from: smtp.from, to, subject, text: email.text });
    return 'smtp';
  }
  throw lastError;
}
