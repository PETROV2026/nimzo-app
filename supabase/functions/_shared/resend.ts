export type ResendEmail = {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  idempotencyKey: string;
};

export async function sendWithResend(email: ResendEmail) {
  const apiKey = Deno.env.get('RESEND_API_KEY') ?? '';
  if (!apiKey) throw new Error('RESEND_API_KEY is not set.');
  if (!email.from) throw new Error('ACCOUNT_EMAIL_FROM is not set.');
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': email.idempotencyKey,
    },
    body: JSON.stringify({
      from: email.from,
      to: [email.to],
      subject: email.subject,
      html: email.html,
      text: email.text,
    }),
  });
  if (response.ok) return;
  const body = (await response.json().catch(() => null)) as { name?: string; message?: string } | null;
  throw new Error(`Resend ${response.status} ${body?.name ?? 'error'}: ${body?.message ?? 'no details'}`);
}
