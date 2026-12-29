/**
 * Transactional Email Service via Brevo Free Tier (300 emails/day)
 *
 * Implements:
 * - Verification emails with 30-minute single-use secure tokens.
 * - Password reset emails with 30-minute single-use secure tokens.
 * - Graceful local development fallback (logs links when BREVO_API_KEY is not set).
 * - One template in the colors of the site.
 */

import { BRAND, BRAND_COLORS } from "../brand";
import { getAppUrl } from "../utils/app-url";

interface SendEmailParams {
  to: string;
  subject: string;
  html: string;
  text: string;
}

interface Letter {
  title: string;
  paragraphs: string[];
  button: { label: string; url: string };
  /** In small letters, at the end. */
  notes: string[];
}

const FONT = "Inter, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

/** Only tables and styles on the elements, because many mail programs drop everything else. */
function toHtml({ title, paragraphs, button, notes }: Letter): string {
  const { background, surface, line, text, main, deep, info } = BRAND_COLORS;
  return `<!DOCTYPE html>
<html lang="en">
  <body style="margin: 0; padding: 40px 16px; background-color: ${background}; color: ${text}; font-family: ${FONT};">
    <table role="presentation" align="center" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 500px; background-color: ${surface}; border: 1px solid ${line}; border-radius: 14px;">
      <tr>
        <td style="padding: 32px;">
          <p style="margin: 0; color: ${main}; font-size: 20px; font-weight: 700;">${BRAND.name}</p>
          <h1 style="margin: 24px 0 0; color: ${text}; font-size: 24px; line-height: 1.3;">${title}</h1>
          ${paragraphs.map((words) => `<p style="margin: 16px 0 0; font-size: 16px; line-height: 1.5;">${words}</p>`).join("\n          ")}
          <table role="presentation" border="0" cellpadding="0" cellspacing="0" style="margin: 24px 0 0;">
            <tr>
              <td style="background-color: ${main}; border-radius: 8px;">
                <a href="${button.url}" target="_blank" style="display: inline-block; padding: 12px 24px; color: ${deep}; font-size: 16px; font-weight: 700; text-decoration: none;">${button.label}</a>
              </td>
            </tr>
          </table>
          ${notes.map((words) => `<p style="margin: 24px 0 0; color: ${info}; font-size: 14px; line-height: 1.5;">${words}</p>`).join("\n          ")}
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

const toText = ({ title, paragraphs, button, notes }: Letter): string =>
  [title, ...paragraphs, `${button.label}:\n${button.url}`, ...notes].join("\n\n");

export class EmailService {
  /**
   * Sends transactional email using Brevo's v3 SMTP REST API.
   */
  private static async sendViaBrevo(params: SendEmailParams): Promise<boolean> {
    const apiKey = process.env.BREVO_API_KEY;
    const senderEmail = process.env.BREVO_SENDER_EMAIL;
    const senderName = process.env.BREVO_SENDER_NAME || BRAND.name;

    // If Brevo is not configured (e.g. initial setup / development), log for convenience
    if (!apiKey) {
      console.warn(
        `[EmailService:DEV_MODE] BREVO_API_KEY not configured. Simulated email to: ${params.to}`
      );
      console.log(`[EmailService:DEV_MODE] Subject: ${params.subject}`);
      console.log(`[EmailService:DEV_MODE] Text: ${params.text}`);
      return true;
    }

    // Brevo only delivers from a sender address verified in the Brevo dashboard
    // (Senders, Domains & Dedicated IPs). There is no safe default to fall back to.
    if (!senderEmail) {
      console.error("[EmailService] BREVO_SENDER_EMAIL is not configured; cannot send email.");
      return false;
    }

    try {
      const response = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "Accept": "application/json",
          "Content-Type": "application/json",
          "api-key": apiKey,
        },
        body: JSON.stringify({
          sender: { name: senderName, email: senderEmail },
          to: [{ email: params.to }],
          subject: params.subject,
          htmlContent: params.html,
          textContent: params.text,
        }),
      });

      if (!response.ok) {
        const errorBody = await response.text();
        console.error(`Brevo API Error (${response.status}) sending "${params.subject}":`, errorBody);
        return false;
      }

      return true;
    } catch (err) {
      console.error("Failed to transmit email via Brevo:", err);
      return false;
    }
  }

  private static send(to: string, subject: string, letter: Letter): Promise<boolean> {
    return this.sendViaBrevo({ to, subject, html: toHtml(letter), text: toText(letter) });
  }

  /**
   * Sends the email verification message containing a 30-minute single-use link.
   */
  static async sendVerificationEmail(to: string, token: string): Promise<boolean> {
    return this.send(to, `Confirm your email for ${BRAND.name}`, {
      title: "Confirm your email",
      paragraphs: [`Welcome to ${BRAND.name}. This link confirms your email address. It works for 30 minutes.`],
      button: { label: "Confirm my email", url: `${getAppUrl()}/verify-email?token=${token}` },
      notes: [
        "An account that is not confirmed is deleted 7 days after sign-up.",
        `If you did not sign up for ${BRAND.name}, you can ignore this email.`,
      ],
    });
  }

  /**
   * Sends the password reset message containing a 30-minute single-use link.
   */
  static async sendPasswordResetEmail(to: string, token: string): Promise<boolean> {
    return this.send(to, `Reset your ${BRAND.name} password`, {
      title: "Choose a new password",
      paragraphs: [`Someone asked for a new password for your ${BRAND.name} account. This link works for 30 minutes.`],
      button: { label: "Choose a new password", url: `${getAppUrl()}/reset-password?token=${token}` },
      notes: [
        "If it was not you, you can ignore this email. Your password stays as it is.",
        "One of your recovery codes also lets you choose a new password.",
      ],
    });
  }
}
