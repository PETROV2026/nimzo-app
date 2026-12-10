import { createClient } from 'jsr:@supabase/supabase-js@2';

import { createHandler, type EmailBackend, reportEmailEnabled } from './handler.ts';
import { bytesToBase64, reportPdfPath } from './report-email.ts';
import { parseAllowedOrigins } from '../_shared/cors.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const resendApiKey = Deno.env.get('RESEND_API_KEY') ?? '';

function fail(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

type ReportRow = {
  id: string;
  folio: number;
  technician_id: string;
  signed_at: string;
  snapshot: Record<string, unknown>;
  service_forms: { name: string; subtitle: string | null } | null;
  profiles: { full_name: string; email: string | null; phone: string | null } | null;
};

const backend: EmailBackend = {
  async getCaller(token) {
    const { data, error } = await admin.auth.getClaims(token);
    if (error || !data?.claims.sub) return null;
    return { id: data.claims.sub, aal: String(data.claims.aal ?? '') };
  },

  async getProfile(userId) {
    const { data, error } = await admin
      .from('profiles')
      .select('role, is_active')
      .eq('id', userId)
      .maybeSingle();
    fail(error);
    return data;
  },

  async getReport(reportId) {
    const { data, error } = await admin
      .from('reports')
      .select(
        'id, folio, technician_id, signed_at, snapshot, service_forms(name, subtitle), profiles(full_name, email, phone)',
      )
      .eq('id', reportId)
      .maybeSingle();
    fail(error);
    if (!data) return null;
    const row = data as unknown as ReportRow;
    return {
      id: row.id,
      folio: row.folio,
      technicianId: row.technician_id,
      formName: row.service_forms?.name ?? '',
      formSubtitle: row.service_forms?.subtitle ?? null,
      signedAt: row.signed_at,
      snapshot: row.snapshot,
      technician: {
        name: row.profiles?.full_name ?? '',
        email: row.profiles?.email ?? null,
        phone: row.profiles?.phone ?? null,
      },
    };
  },

  async claimDelivery(reportId, resend) {
    const { data, error } = await admin.rpc('claim_report_delivery', {
      target_report: reportId,
      resend,
    });
    fail(error);
    const [claim] = data as { outcome: 'claimed' | 'busy' | 'sent'; attempt: number }[];
    return claim;
  },

  async finishDelivery(reportId, attempt, result) {
    const { error } = await admin.rpc('finish_report_delivery', {
      target_report: reportId,
      attempt_number: attempt,
      sent_to: result.recipients,
      copied_to: result.copies,
      provider_message_id: result.messageId,
      failure: result.error,
    });
    fail(error);
  },

  async renderPdf(report) {
    const { data, error } = await admin.storage.from('report-files').download(reportPdfPath(report));
    if (error || !data) return null;
    return bytesToBase64(new Uint8Array(await data.arrayBuffer()));
  },

  async sendEmail(email) {
    if (!resendApiKey) return { ok: false, error: 'RESEND_API_KEY is not set.' };
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': email.idempotencyKey,
      },
      body: JSON.stringify({
        from: email.from,
        to: email.to,
        cc: email.cc.length > 0 ? email.cc : undefined,
        reply_to: email.replyTo ?? undefined,
        subject: email.subject,
        html: email.html,
        text: email.text,
        attachments: [{ filename: email.attachment.filename, content: email.attachment.content }],
      }),
    });
    const body = (await response.json().catch(() => null)) as
      | { id?: string; name?: string; message?: string }
      | null;
    if (response.ok && body?.id) return { ok: true, id: body.id };
    return {
      ok: false,
      error: `Resend ${response.status} ${body?.name ?? 'error'}: ${body?.message ?? 'no details'}`,
    };
  },
};

Deno.serve(
  createHandler(
    backend,
    {
      fromAddress: Deno.env.get('REPORT_EMAIL_FROM') ?? null,
      copyAddress: Deno.env.get('REPORT_EMAIL_COPY') ?? null,
      enabled: reportEmailEnabled(Deno.env.get('REPORT_EMAIL_ENABLED')),
    },
    { allowedOrigins: parseAllowedOrigins(Deno.env.get('ALLOWED_ORIGINS')) },
  ),
);
