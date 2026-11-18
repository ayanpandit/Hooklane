import { config } from "../config/env.js";

interface SendEmailParams {
  toEmail: string;
  toName: string;
  subject: string;
  htmlContent: string;
}

export async function sendEmail({ toEmail, toName, subject, htmlContent }: SendEmailParams): Promise<boolean> {
  if (!config.brevoApiKey || config.brevoApiKey === "your_brevo_api_key") {
    console.log(`[Email Dev Fallback] To: ${toEmail} | Subject: ${subject}`);
    console.log(`[Email Content]:\n${htmlContent}`);
    return true;
  }

  try {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "accept": "application/json",
        "api-key": config.brevoApiKey,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        sender: {
          name: "Hooklane",
          email: config.brevoSenderEmail,
        },
        to: [{ email: toEmail, name: toName }],
        subject,
        htmlContent,
      }),
    });

    return res.ok;
  } catch (error) {
    console.error("Failed to send email via Brevo:", error);
    return false;
  }
}

export async function sendVerificationEmail(toEmail: string, name: string, token: string): Promise<boolean> {
  const verifyUrl = `${config.frontendUrl}/verify-email?token=${token}`;
  return sendEmail({
    toEmail,
    toName: name,
    subject: "Verify your Hooklane account",
    htmlContent: `
      <div style="font-family: sans-serif; max-width: 560px; margin: 0 auto; padding: 24px;">
        <h2 style="color: #111;">Verify your email for Hooklane</h2>
        <p>Hi ${name},</p>
        <p>Thank you for signing up. Please verify your email address by clicking the button below:</p>
        <p style="margin: 28px 0;">
          <a href="${verifyUrl}" style="background-color: #000; color: #fff; padding: 12px 24px; text-decoration: none; border-radius: 9999px; font-weight: 500;">
            Verify Email
          </a>
        </p>
        <p style="color: #666; font-size: 13px;">Or copy and paste this link in your browser:<br/><a href="${verifyUrl}">${verifyUrl}</a></p>
      </div>
    `,
  });
}

export async function sendPasswordResetEmail(toEmail: string, name: string, token: string): Promise<boolean> {
  const resetUrl = `${config.frontendUrl}/reset-password?token=${token}`;
  return sendEmail({
    toEmail,
    toName: name,
    subject: "Reset your Hooklane password",
    htmlContent: `
      <div style="font-family: sans-serif; max-width: 560px; margin: 0 auto; padding: 24px;">
        <h2 style="color: #111;">Password Reset Request</h2>
        <p>Hi ${name},</p>
        <p>We received a request to reset your password. Click the button below to choose a new password:</p>
        <p style="margin: 28px 0;">
          <a href="${resetUrl}" style="background-color: #000; color: #fff; padding: 12px 24px; text-decoration: none; border-radius: 9999px; font-weight: 500;">
            Reset Password
          </a>
        </p>
        <p style="color: #666; font-size: 13px;">This link will expire in 1 hour. If you didn't request this, you can ignore this email.</p>
      </div>
    `,
  });
}
