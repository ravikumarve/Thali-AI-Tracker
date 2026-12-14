import { Email } from "@convex-dev/auth/providers/Email";
import { RandomReader, generateRandomString } from "@oslojs/crypto/random";

export const emailOtp = Email({
  id: "email-otp",
  maxAge: 60 * 15, // 15 minutes
  // This function can be asynchronous
  async generateVerificationToken() {
    const random: RandomReader = {
      read(bytes: Uint8Array) {
        crypto.getRandomValues(bytes);
      },
    };
    const alphabet = "0123456789";
    return generateRandomString(random, alphabet, 6);
  },
  async sendVerificationRequest({ identifier: email, token }) {
    const resendKey = process.env.RESEND_API_KEY?.trim();
    if (resendKey) {
      const from =
        process.env.RESEND_FROM_EMAIL?.trim() || "Thali AI <onboarding@resend.dev>";
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from,
          to: [email],
          subject: `${token} is your Thali AI sign-in code`,
          text: `Your Thali AI verification code is ${token}. It expires in 15 minutes.`,
          html: `<p>Your Thali AI verification code is <strong>${token}</strong>.</p><p>It expires in 15 minutes.</p>`,
        }),
      });
      if (!res.ok) {
        const body = (await res.text().catch(() => "")).slice(0, 300);
        console.error("Resend emailOtp failed:", res.status, body);
        throw new Error(`Could not send the sign-in code (HTTP ${res.status})`);
      }
      return;
    }

    const res = await fetch(freebuffEmailOtpUrl(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...freebuffEmailOtpHeaders(),
      },
      body: JSON.stringify({ to: email, otp: token }),
    });
    if (!res.ok) {
      const body = (await res.text().catch(() => "")).slice(0, 300);
      console.error("Freebuff emailOtp failed:", res.status, body);
      throw new Error(`Could not send the sign-in code (HTTP ${res.status})`);
    }
  },
});

// Sign-in codes are sent by the Freebuff integrations gateway, which knows
// this project by its own key: VLY_INTEGRATION_KEY, a Convex environment
// variable set when the project was created. The email's wording is fixed by
// the gateway.
function freebuffEmailOtpUrl(): string {
  const base =
    process.env.VLY_INTEGRATION_BASE_URL || "https://integrations.vly.ai";
  return `${base.replace(/\/+$/, "")}/v1/email/otp`;
}

function freebuffEmailOtpHeaders(): Record<string, string> {
  const key = process.env.VLY_INTEGRATION_KEY;
  if (!key) {
    throw new Error(
      "Neither RESEND_API_KEY nor VLY_INTEGRATION_KEY is set on this Convex deployment, so email sign-in cannot send codes.",
    );
  }
  return { Authorization: `Bearer ${key}` };
}
