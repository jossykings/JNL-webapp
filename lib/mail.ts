export function mailConfigured(): boolean {
  return !!process.env.MAIL_WEBHOOK_URL;
}

export async function sendMail(
  to: string,
  subject: string,
  text: string
): Promise<{ ok: boolean }> {
  if (!mailConfigured()) return { ok: false };
  try {
    await fetch(process.env.MAIL_WEBHOOK_URL as string, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(process.env.MAIL_WEBHOOK_TOKEN
          ? { Authorization: `Bearer ${process.env.MAIL_WEBHOOK_TOKEN}` }
          : {}),
      },
      body: JSON.stringify({ to, subject, text, from: process.env.MAIL_FROM }),
    });
    return { ok: true };
  } catch {
    return { ok: false };
  }
}