// Outgoing email over SMTP (e.g. a Gmail account with an app password). Optional: without the
// SMTP_* settings the site still works, and password resets go through the admin's Users page.

import nodemailer from "nodemailer";

function config(env: Record<string, string | undefined> = process.env) {
  const host = env.SMTP_HOST?.trim();
  const user = env.SMTP_USER?.trim();
  const pass = env.SMTP_PASS?.trim();
  if (!host || !user || !pass) return null;
  const port = Number(env.SMTP_PORT) || 465;
  return { host, port, secure: port === 465, auth: { user, pass }, from: env.MAIL_FROM?.trim() || `Niwarift <${user}>` };
}

export function mailConfigured(): boolean {
  return config() !== null;
}

export async function sendMail(to: string, subject: string, text: string): Promise<void> {
  const c = config();
  if (!c) throw new Error("Email isn't set up on this server.");
  const t = nodemailer.createTransport({ host: c.host, port: c.port, secure: c.secure, auth: c.auth });
  await t.sendMail({ from: c.from, to, subject, text });
}
