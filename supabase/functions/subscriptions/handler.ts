import { isFakeDomain, paymentEmail, welcomeEmail } from '../_shared/account-email.ts';
import { createCors, type CorsOptions } from '../_shared/cors.ts';
import { coveredYear } from '../_shared/subscription-dates.ts';

export type Account = {
  id: string;
  email: string;
  full_name: string;
  role: 'technician' | 'admin';
  is_active: boolean;
  last_sign_in_at: string | null;
};

export type RecordedPayment = {
  paymentId: string;
  technicianId: string;
  coversFrom: string;
  coversUntil: string;
  duplicate: boolean;
};

export type OutgoingEmail = {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  idempotencyKey: string;
};

export class StaleSubscription extends Error {
  constructor() {
    super('The paid-until date changed while the payment was being registered.');
  }
}

export type SubscriptionsBackend = {
  getCaller(token: string): Promise<{ id: string; aal: string } | null>;
  findAccount(email: string): Promise<Account | null>;
  getAccount(id: string): Promise<Account | null>;
  createTechnician(input: { email: string; fullName: string; phone: string | null }): Promise<{ id: string }>;
  setActive(userId: string, active: boolean): Promise<void>;
  getPaidUntil(technicianId: string): Promise<string | null>;
  recordPayment(input: {
    technicianId: string;
    amount: number;
    paidOn: string;
    trackingKey: string | null;
    coversFrom: string;
    coversUntil: string;
    expectedPaidUntil: string | null;
    adminId: string;
  }): Promise<RecordedPayment>;
  createPasswordToken(email: string): Promise<string>;
  sendEmail(email: OutgoingEmail): Promise<void>;
  today(): string;
};

export type SubscriptionsSettings = { panelUrl: string; fromAddress: string };

class UserError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

type EmailOutcome = 'sent' | 'failed' | 'not_sent';

function json(status: number, body: unknown, headers: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json' },
  });
}

function text(value: unknown, message: string) {
  if (typeof value !== 'string' || value.trim() === '') throw new UserError(400, message);
  return value.trim();
}

function email(value: unknown) {
  const address = text(value, 'Ingresa el correo.').toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) throw new UserError(400, 'Ingresa un correo válido.');
  return address;
}

function phone(value: unknown) {
  if (value === undefined || value === null || value === '') return null;
  const digits = typeof value === 'string' ? value.replace(/[\s-]/g, '') : '';
  if (!/^\d{10}$/.test(digits)) throw new UserError(400, 'El teléfono debe tener 10 dígitos.');
  return digits;
}

function amount(value: unknown) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > 1_000_000) {
    throw new UserError(400, 'Ingresa el monto pagado.');
  }
  return Math.round(value * 100) / 100;
}

function date(value: unknown, today: string) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) {
    throw new UserError(400, 'Ingresa la fecha del pago.');
  }
  if (value > today) throw new UserError(400, 'La fecha del pago no puede ser posterior a hoy.');
  return value;
}

function trackingKey(value: unknown) {
  if (typeof value !== 'string') return null;
  const key = value.trim().toUpperCase();
  return key === '' ? null : key.slice(0, 64);
}

function userId(value: unknown) {
  if (typeof value !== 'string' || !/^[0-9a-f-]{36}$/i.test(value)) throw new UserError(400, 'Falta el técnico.');
  return value;
}

export function createHandler(
  backend: SubscriptionsBackend,
  settings: SubscriptionsSettings,
  options: CorsOptions = {},
) {
  const cors = createCors(options);
  const panelUrl = settings.panelUrl.replace(/\/+$/, '');

  async function sendAccountEmail(account: Account, paidUntil: string, idempotencyKey: string) {
    if (isFakeDomain(account.email)) return 'not_sent' as EmailOutcome;
    try {
      if (!panelUrl) throw new Error('PANEL_URL is not set.');
      const content = account.last_sign_in_at
        ? paymentEmail({ fullName: account.full_name, paidUntil, downloadUrl: `${panelUrl}/descargar` })
        : welcomeEmail({
            fullName: account.full_name,
            paidUntil,
            activationUrl: `${panelUrl}/activar?token=${encodeURIComponent(
              await backend.createPasswordToken(account.email),
            )}`,
          });
      await backend.sendEmail({
        from: settings.fromAddress,
        to: account.email,
        ...content,
        idempotencyKey,
      });
      return 'sent' as EmailOutcome;
    } catch (error) {
      console.warn(
        JSON.stringify({
          message: 'Account email failed',
          technician: account.id,
          error: error instanceof Error ? error.message : String(error),
        }),
      );
      return 'failed' as EmailOutcome;
    }
  }

  async function registerPayment(body: Record<string, unknown>, adminId: string) {
    const today = backend.today();
    const address = email(body.email);
    const fullName = text(body.full_name, 'Ingresa el nombre completo.');
    const phoneNumber = phone(body.phone);
    const paid = amount(body.amount);
    const paidOn = date(body.paid_on, today);
    const key = trackingKey(body.tracking_key);

    let account = await backend.findAccount(address);
    if (account?.role === 'admin') {
      throw new UserError(409, 'Ese correo es de un administrador. Usa otro correo para la cuenta del técnico.');
    }
    let created = false;
    if (!account) {
      const { id } = await backend.createTechnician({ email: address, fullName, phone: phoneNumber });
      account = { id, email: address, full_name: fullName, role: 'technician', is_active: true, last_sign_in_at: null };
      created = true;
    }

    let recorded: RecordedPayment | null = null;
    for (let attempt = 0; attempt < 2 && !recorded; attempt += 1) {
      const currentPaidUntil = await backend.getPaidUntil(account.id);
      const year = coveredYear({ paidOn, currentPaidUntil });
      try {
        recorded = await backend.recordPayment({
          technicianId: account.id,
          amount: paid,
          paidOn,
          trackingKey: key,
          coversFrom: year.from,
          coversUntil: year.until,
          expectedPaidUntil: currentPaidUntil,
          adminId,
        });
      } catch (error) {
        if (!(error instanceof StaleSubscription) || attempt === 1) throw error;
      }
    }
    if (!recorded) throw new Error('The payment was not recorded.');

    if (recorded.duplicate && recorded.technicianId !== account.id) {
      throw new UserError(409, 'Esa clave de rastreo ya se registró para otra cuenta.');
    }

    if (!recorded.duplicate && !account.is_active) await backend.setActive(account.id, true);

    const emailOutcome: EmailOutcome = recorded.duplicate
      ? 'not_sent'
      : await sendAccountEmail(account, recorded.coversUntil, `payment/${recorded.paymentId}`);

    return {
      technician_id: account.id,
      created,
      duplicate: recorded.duplicate,
      covers_from: recorded.coversFrom,
      covers_until: recorded.coversUntil,
      email: emailOutcome,
    };
  }

  async function resendEmail(body: Record<string, unknown>) {
    const id = userId(body.technician_id);
    const account = await backend.getAccount(id);
    const paidUntil = account ? await backend.getPaidUntil(id) : null;
    if (!account || !paidUntil) throw new UserError(404, 'Este técnico no tiene pagos registrados.');
    const outcome = await sendAccountEmail(account, paidUntil, `resend/${id}/${crypto.randomUUID()}`);
    return { technician_id: id, email: outcome };
  }

  return async function handle(request: Request): Promise<Response> {
    const headers = cors.headersFor(request);
    const reply = (status: number, body: unknown) => json(status, body, headers);
    if (cors.rejects(request)) return reply(403, { error: 'Origen no permitido.' });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return reply(405, { error: 'Método no permitido.' });

    try {
      const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
      const session = token ? await backend.getCaller(token) : null;
      if (!session) throw new UserError(401, 'Tu sesión expiró. Vuelve a iniciar sesión.');
      const caller = await backend.getAccount(session.id);
      if (!caller || caller.role !== 'admin' || !caller.is_active) {
        throw new UserError(403, 'Solo un administrador activo puede registrar pagos.');
      }
      if (session.aal !== 'aal2') {
        throw new UserError(
          403,
          'Verifica tu sesión con el código de tu app de autenticación para registrar pagos.',
        );
      }

      let body: Record<string, unknown>;
      try {
        body = await request.json();
      } catch {
        throw new UserError(400, 'La solicitud no es válida.');
      }

      switch (body.action) {
        case 'register_payment':
          return reply(200, await registerPayment(body, session.id));
        case 'resend_email':
          return reply(200, await resendEmail(body));
        default:
          throw new UserError(400, 'Acción no válida.');
      }
    } catch (error) {
      if (error instanceof UserError) return reply(error.status, { error: error.message });
      console.error(
        JSON.stringify({
          message: 'Subscriptions request failed',
          error: error instanceof Error ? error.message : String(error),
        }),
      );
      return reply(500, { error: 'No se pudo completar. Inténtalo de nuevo.' });
    }
  };
}
