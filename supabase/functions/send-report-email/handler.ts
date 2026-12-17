import { createCors, type CorsOptions } from '../_shared/cors.ts';
import {
  reportEmailContent,
  reportEmailSender,
  reportRecipients,
  type ReportEmailSnapshot,
} from './report-email.ts';

export type DeliveryReport = {
  id: string;
  folio: number;
  technicianId: string;
  formName: string;
  formSubtitle: string | null;
  signedAt: string;
  snapshot: ReportEmailSnapshot;
  technician: { name: string; email: string | null; phone: string | null };
};

export type ClaimResult = { outcome: 'claimed' | 'busy' | 'sent'; attempt: number };

export type DeliveryResult = {
  recipients: string[];
  copies: string[];
  messageId: string | null;
  error: string | null;
};

export type OutgoingEmail = {
  from: string;
  to: string[];
  cc: string[];
  replyTo: string | null;
  subject: string;
  html: string;
  text: string;
  attachment: { filename: string; content: string };
  idempotencyKey: string;
};

export type SendResult = { ok: true; id: string } | { ok: false; error: string };

export type EmailBackend = {
  getCaller(token: string): Promise<{ id: string; aal: string } | null>;
  getProfile(userId: string): Promise<{ role: string; is_active: boolean } | null>;
  getReport(reportId: string): Promise<DeliveryReport | null>;
  claimDelivery(reportId: string, resend: boolean): Promise<ClaimResult>;
  finishDelivery(reportId: string, attempt: number, result: DeliveryResult): Promise<void>;
  renderPdf(report: DeliveryReport): Promise<string | null>;
  sendEmail(email: OutgoingEmail): Promise<SendResult>;
};

export type EmailSettings = {
  fromAddress: string | null;
  copyAddress: string | null;
  enabled?: boolean;
};

export function reportEmailEnabled(value: string | undefined) {
  return !['false', '0', 'off', 'no'].includes((value ?? '').trim().toLowerCase());
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const NO_PDF = 'The report PDF was not found in the report folder.';
const NO_RECIPIENTS = 'There is no address to send the report to.';
const PAUSED = 'Report emails are paused (REPORT_EMAIL_ENABLED=false); nothing was sent.';

function json(status: number, body: unknown, headers: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json' },
  });
}

function canSend(
  profile: { role: string; is_active: boolean } | null,
  caller: { id: string; aal: string },
  report: DeliveryReport,
) {
  if (!profile?.is_active) return false;
  if (profile.role === 'admin') return caller.aal === 'aal2';
  return profile.role === 'technician' && report.technicianId === caller.id;
}

export function createHandler(backend: EmailBackend, settings: EmailSettings, options: CorsOptions = {}) {
  const cors = createCors(options);

  type Refusal = { status: number; body: Record<string, string> };
  type Prepared = { report: DeliveryReport; claim: ClaimResult; fromAddress: string };

  async function prepare(request: Request): Promise<Refusal | Prepared> {
    const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
    const caller = token ? await backend.getCaller(token) : null;
    if (!caller) return { status: 401, body: { error: 'Tu sesión expiró. Vuelve a iniciar sesión.' } };

    let body: Record<string, unknown> | null;
    try {
      body = (await request.json()) as Record<string, unknown> | null;
    } catch {
      body = null;
    }
    const reportId = body?.report_id;
    const resend = body?.resend === true;
    if (typeof reportId !== 'string' || !uuidPattern.test(reportId)) {
      return { status: 400, body: { error: 'La solicitud no es válida.' } };
    }

    const profile = await backend.getProfile(caller.id);
    if (!profile?.is_active) return { status: 403, body: { error: 'Tu cuenta no puede enviar reportes.' } };
    const report = await backend.getReport(reportId);
    if (!report || (profile.role !== 'admin' && report.technicianId !== caller.id)) {
      return { status: 404, body: { error: 'No se encontró el reporte.' } };
    }
    if (!canSend(profile, caller, report) || (resend && profile.role !== 'admin')) {
      return { status: 403, body: { error: 'Tu cuenta no puede enviar este reporte.' } };
    }
    if (!settings.fromAddress) {
      return { status: 503, body: { error: 'El envío de correos no está configurado.' } };
    }

    const claim = await backend.claimDelivery(report.id, resend);
    if (claim.outcome === 'sent') return { status: 200, body: { status: 'sent' } };
    if (claim.outcome === 'busy') {
      return {
        status: 409,
        body: { status: 'sending', error: 'El correo de este reporte se está enviando. Espera un momento.' },
      };
    }
    return { report, claim, fromAddress: settings.fromAddress };
  }

  return async function handle(request: Request): Promise<Response> {
    const headers = cors.headersFor(request);
    const reply = (status: number, body: unknown) => json(status, body, headers);
    if (cors.rejects(request)) return reply(403, { error: 'Origen no permitido.' });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return reply(405, { error: 'Método no permitido.' });

    const prepared = await prepare(request).catch((error: unknown) => {
      console.error(error);
      return { status: 500, body: { error: 'No se pudo enviar el correo. Intenta de nuevo.' } };
    });
    if ('status' in prepared) return reply(prepared.status, prepared.body);
    const { report, claim, fromAddress } = prepared;

    const recipients = reportRecipients(report.snapshot, { copyAddress: settings.copyAddress });
    const finish = (messageId: string | null, error: string | null) =>
      backend.finishDelivery(report.id, claim.attempt, {
        recipients: recipients.to,
        copies: recipients.cc,
        messageId,
        error,
      });
    const failed = async (status: number, error: string, message: string) => {
      await finish(null, error);
      return reply(status, { status: 'failed', error: message });
    };

    try {
      if (recipients.to.length === 0) {
        return await failed(422, NO_RECIPIENTS, 'El reporte no tiene a quién enviarse.');
      }
      const pdf = await backend.renderPdf(report);
      if (!pdf) {
        return await failed(503, NO_PDF, 'El PDF del reporte todavía no está en la nube.');
      }
      if (settings.enabled === false) {
        await finish(null, PAUSED);
        return reply(503, { status: 'paused', error: 'El envío de correos está en pausa.' });
      }
      const content = reportEmailContent(report);
      const result = await backend.sendEmail({
        from: reportEmailSender(fromAddress, report.technician.name),
        to: recipients.to,
        cc: recipients.cc,
        replyTo: report.technician.email,
        subject: content.subject,
        html: content.html,
        text: content.text,
        attachment: { filename: content.filename, content: pdf },
        idempotencyKey: `report-email/${report.id}/${claim.attempt}`,
      });
      if (!result.ok) {
        return await failed(502, result.error, 'No se pudo enviar el correo. Intenta de nuevo.');
      }
      await finish(result.id, null);
      return reply(200, { status: 'sent' });
    } catch (error) {
      console.error(error);
      const detail = error instanceof Error ? error.message : String(error);
      try {
        await finish(null, `Unexpected error: ${detail}`);
      } catch (finishError) {
        console.error(finishError);
      }
      return reply(500, { status: 'failed', error: 'No se pudo enviar el correo. Intenta de nuevo.' });
    }
  };
}
