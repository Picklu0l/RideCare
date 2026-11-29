import nodemailer, { type Transporter } from "nodemailer";
import { splitBilingualMessage } from "@/lib/templates";

export function isGmailConfigured(): boolean {
  const user = process.env.GMAIL_USER?.trim();
  const pass = process.env.GMAIL_APP_PASSWORD?.trim();
  return Boolean(user && pass && !pass.includes("xxxx"));
}

function getValidatedGmailCredentials(): { gmailUser: string; gmailPass: string } {
  const gmailUser = process.env.GMAIL_USER!.trim();
  const gmailPass = process.env.GMAIL_APP_PASSWORD!.trim().replace(/\s+/g, "");

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(gmailUser)) {
    throw new Error("GMAIL_USER is not a valid email address. Set your Gmail address in .env.local.");
  }

  return { gmailUser, gmailPass };
}

export function createRideCareTransporter(): Transporter | null {
  if (!isGmailConfigured()) return null;
  const { gmailUser, gmailPass } = getValidatedGmailCredentials();
  return nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    pool: true,
    maxConnections: 3,
    maxMessages: 100,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
    auth: {
      user: gmailUser,
      pass: gmailPass,
    },
  });
}

function escapeHtml(str: string): string {
  return str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export async function sendRideCareEmail(params: {
  to: string;
  subject: string;
  messageText: string;
  businessName?: string;
  replyTo?: string;
  transporter?: Transporter | null;
}): Promise<{ delivered: boolean; simulated: boolean; messageId?: string }> {
  const { to, subject, messageText, businessName = "RideCare Motors", replyTo, transporter } = params;

  if (!isGmailConfigured()) {
    return {
      delivered: false,
      simulated: true,
      messageId: `demo-${Date.now()}`,
    };
  }

  const { gmailUser, gmailPass } = getValidatedGmailCredentials();

  const ownTransporter = !transporter;
  const activeTransporter =
    transporter ??
    nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
      auth: {
        user: gmailUser,
        pass: gmailPass,
      },
    });

  const { en, bn } = splitBilingualMessage(messageText);

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 20px; color: #0f172a; background: #f8fafc;">
      <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 24px;">
        <div style="font-size: 13px; font-weight: 700; color: #0f766e; letter-spacing: 0.04em; text-transform: uppercase; margin-bottom: 12px;">
          ${escapeHtml(businessName)}
        </div>
        <p style="font-size: 15px; line-height: 1.6; margin: 0 0 16px 0; white-space: pre-line;">${escapeHtml(en)}</p>
        ${
          bn
            ? `<div style="border-top: 1px solid #e2e8f0; padding-top: 16px; margin-top: 16px;">
                 <div style="font-size: 11px; font-weight: 600; color: #64748b; text-transform: uppercase; margin-bottom: 6px;">বাংলা / Bengali</div>
                 <p style="font-size: 15px; line-height: 1.7; margin: 0; white-space: pre-line;">${escapeHtml(bn)}</p>
               </div>`
            : ""
        }
      </div>
    </div>
  `;

  try {
    const info = await activeTransporter.sendMail({
      from: `"${businessName}" <${gmailUser}>`,
      to,
      replyTo: replyTo || gmailUser,
      subject,
      text: messageText,
      html,
    });

    return {
      delivered: true,
      simulated: false,
      messageId: info.messageId,
    };
  } finally {
    if (ownTransporter) {
      activeTransporter.close();
    }
  }
}
