import { companyPaymentEmail, isFakeDomain, paymentEmail, welcomeEmail } from '../_shared/account-email.ts';
import { createCors, type CorsOptions } from '../_shared/cors.ts';
import { coveredYear, subscriptionStage } from '../_shared/subscription-dates.ts';

export type Account = {
  id: string;
  email: string;
  full_name: string;
  role: 'technician' | 'admin';
  is_active: boolean;
  last_sign_in_at: string | null;
  company_id: string | null;
};

export type Company = { id: string; name: string; contact_email: string | null };

export type CompanySubscription = { paidUntil: string; deactivatedTechnicians: string[] };

export type RecordedPayment = {
  paymentId: string;
  companyId: string;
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
  getCompany(id: string): Promise<Company | null>;
  createCompany(input: {
    name: string;
    contactEmail: string | null;
    contactPhone: string | null;
  }): Promise<Company>;
  listTechnicians(companyId: string): Promise<Account[]>;
  createTechnician(input: {
    email: string;
    fullName: string;
    phone: string | null;
    companyId: string;
  }): Promise<{ id: string }>;
  setActive(userId: string, active: boolean): Promise<void>;
  getSubscription(companyId: string): Promise<CompanySubscription | null>;
  findPayment(trackingKey: string): Promise<{ companyId: string } | null>;
  recordPayment(input: {
    companyId: string;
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

type TechnicianInput = { email: string; fullName: string; phone: string | null };

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

function optionalText(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

function email(value: unknown) {
  const address = text(value, 'Ingresa el correo.').toLowerCase();
  if (!emailPattern.test(address)) throw new UserError(400, 'Ingresa un correo válido.');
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

function uuid(value: unknown, message: string) {
  if (typeof value !== 'string' || !/^[0-9a-f-]{36}$/i.test(value)) throw new UserError(400, message);
  return value;
}

function newCompany(value: unknown) {
  const input = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const name = text(input.name, 'Ingresa el nombre de la empresa.');
  const contact = optionalText(input.contact_email).toLowerCase();
  if (contact && !emailPattern.test(contact)) throw new UserError(400, 'Ingresa un correo de contacto válido.');
  return { name, contactEmail: contact || null, contactPhone: phone(input.contact_phone) };
}

function technicianList(value: unknown): TechnicianInput[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > 200) throw new UserError(400, 'La lista de técnicos no es válida.');
  const byEmail = new Map<string, TechnicianInput>();
  for (const item of value) {
    const input = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const address = email(input.email);
    byEmail.set(address, { email: address, fullName: optionalText(input.full_name), phone: phone(input.phone) });
  }
  return [...byEmail.values()];
}

function combine(outcomes: EmailOutcome[]): EmailOutcome {
  if (outcomes.includes('failed')) return 'failed';
  return outcomes.includes('sent') ? 'sent' : 'not_sent';
}

export function createHandler(
  backend: SubscriptionsBackend,
  settings: SubscriptionsSettings,
  options: CorsOptions = {},
) {
  const cors = createCors(options);
  const panelUrl = settings.panelUrl.replace(/\/+$/, '');

  async function deliver(to: string, idempotencyKey: string, build: () => Promise<{ subject: string; html: string; text: string }>) {
    if (isFakeDomain(to)) return 'not_sent' as EmailOutcome;
    try {
      if (!panelUrl) throw new Error('PANEL_URL is not set.');
      await backend.sendEmail({ from: settings.fromAddress, to, ...(await build()), idempotencyKey });
      return 'sent' as EmailOutcome;
    } catch (error) {
      console.warn(
        JSON.stringify({
          message: 'Account email failed',
          idempotencyKey,
          error: error instanceof Error ? error.message : String(error),
        }),
      );
      return 'failed' as EmailOutcome;
    }
  }

  function sendAccountEmail(account: Account, paidUntil: string, idempotencyKey: string) {
    return deliver(account.email, idempotencyKey, async () =>
      account.last_sign_in_at
        ? paymentEmail({ fullName: account.full_name, paidUntil, downloadUrl: `${panelUrl}/descargar` })
        : welcomeEmail({
            fullName: account.full_name,
            paidUntil,
            activationUrl: `${panelUrl}/activar?token=${encodeURIComponent(
              await backend.createPasswordToken(account.email),
            )}`,
          }),
    );
  }

  async function checkNewAccount(address: string, companyId: string | null) {
    const account = await backend.findAccount(address);
    if (!account) return null;
    if (account.role === 'admin') {
      throw new UserError(409, `${address} es de un administrador. Usa otro correo para el técnico.`);
    }
    if (account.company_id !== companyId) {
      throw new UserError(409, `${address} es de un técnico de otra empresa.`);
    }
    return account;
  }

  async function registerPayment(body: Record<string, unknown>, adminId: string) {
    const today = backend.today();
    const paid = amount(body.amount);
    const paidOn = date(body.paid_on, today);
    const key = trackingKey(body.tracking_key);
    const people = technicianList(body.technicians);

    let company: Company | null = null;
    let companyInput: ReturnType<typeof newCompany> | null = null;
    if (body.company_id !== undefined && body.company_id !== null) {
      company = await backend.getCompany(uuid(body.company_id, 'Falta la empresa.'));
      if (!company) throw new UserError(404, 'No encontramos la empresa.');
    } else {
      companyInput = newCompany(body.company);
      if (people.length === 0) throw new UserError(400, 'Agrega al menos un técnico de la empresa.');
    }

    const listed: { person: TechnicianInput; account: Account | null }[] = [];
    for (const person of people) {
      const account = await checkNewAccount(person.email, company?.id ?? null);
      if (!account && !person.fullName) {
        throw new UserError(400, `Ingresa el nombre completo de ${person.email}.`);
      }
      listed.push({ person, account });
    }

    if (key) {
      const existing = await backend.findPayment(key);
      if (existing && existing.companyId !== company?.id) {
        throw new UserError(409, 'Esa clave de rastreo ya se registró para otra empresa.');
      }
    }

    const companyCreated = !company;
    if (!company) company = await backend.createCompany(companyInput!);
    const companyId = company.id;

    let recorded: RecordedPayment | null = null;
    let before: CompanySubscription | null = null;
    for (let attempt = 0; attempt < 2 && !recorded; attempt += 1) {
      before = await backend.getSubscription(companyId);
      const year = coveredYear({ paidOn, currentPaidUntil: before?.paidUntil ?? null });
      try {
        recorded = await backend.recordPayment({
          companyId,
          amount: paid,
          paidOn,
          trackingKey: key,
          coversFrom: year.from,
          coversUntil: year.until,
          expectedPaidUntil: before?.paidUntil ?? null,
          adminId,
        });
      } catch (error) {
        if (!(error instanceof StaleSubscription) || attempt === 1) throw error;
      }
    }
    if (!recorded) throw new Error('The payment was not recorded.');
    if (recorded.companyId !== companyId) {
      throw new UserError(409, 'Esa clave de rastreo ya se registró para otra empresa.');
    }

    const listedIds = new Set(listed.flatMap(({ account }) => (account ? [account.id] : [])));
    const reactivate = new Set([...(recorded.duplicate ? [] : (before?.deactivatedTechnicians ?? [])), ...listedIds]);
    let reactivated = 0;
    for (const technician of await backend.listTechnicians(companyId)) {
      if (technician.is_active || !reactivate.has(technician.id)) continue;
      await backend.setActive(technician.id, true);
      reactivated += 1;
    }

    const createdIds = new Set<string>();
    for (const { person, account } of listed) {
      if (account) continue;
      const existing = await backend.findAccount(person.email);
      if (existing) continue;
      const { id } = await backend.createTechnician({
        email: person.email,
        fullName: person.fullName,
        phone: person.phone,
        companyId,
      });
      createdIds.add(id);
    }

    const technicians = (await backend.listTechnicians(companyId)).filter((t) => t.is_active);
    const outcomes: EmailOutcome[] = [];
    for (const technician of technicians) {
      if (recorded.duplicate && !createdIds.has(technician.id)) continue;
      outcomes.push(
        await sendAccountEmail(technician, recorded.coversUntil, `payment/${recorded.paymentId}/${technician.id}`),
      );
    }
    const contact = company.contact_email?.toLowerCase();
    if (!recorded.duplicate && contact && !technicians.some((t) => t.email.toLowerCase() === contact)) {
      outcomes.push(
        await deliver(contact, `payment/${recorded.paymentId}/contact`, async () =>
          companyPaymentEmail({
            companyName: company.name,
            paidUntil: recorded.coversUntil,
            activeTechnicians: technicians.length,
            downloadUrl: `${panelUrl}/descargar`,
          }),
        ),
      );
    }

    return {
      company_id: companyId,
      company_created: companyCreated,
      duplicate: recorded.duplicate,
      covers_from: recorded.coversFrom,
      covers_until: recorded.coversUntil,
      created: createdIds.size,
      reactivated,
      email: combine(outcomes),
    };
  }

  async function addTechnician(body: Record<string, unknown>) {
    const companyId = uuid(body.company_id, 'Falta la empresa.');
    const address = email(body.email);
    const fullName = text(body.full_name, 'Ingresa el nombre completo.');
    const phoneNumber = phone(body.phone);
    const company = await backend.getCompany(companyId);
    if (!company) throw new UserError(404, 'No encontramos la empresa.');
    const subscription = await backend.getSubscription(companyId);
    if (!subscription) {
      throw new UserError(409, 'Esta empresa no tiene pagos registrados. Registra su primer pago con el técnico.');
    }
    if (subscriptionStage(subscription.paidUntil, backend.today()) === 'deactivated') {
      throw new UserError(409, 'La suscripción de esta empresa venció. Registra su pago con el técnico.');
    }
    if (await checkNewAccount(address, companyId)) {
      throw new UserError(409, `${address} ya es técnico de esta empresa.`);
    }
    const { id } = await backend.createTechnician({ email: address, fullName, phone: phoneNumber, companyId });
    const account: Account = {
      id,
      email: address,
      full_name: fullName,
      role: 'technician',
      is_active: true,
      last_sign_in_at: null,
      company_id: companyId,
    };
    const outcome = await sendAccountEmail(account, subscription.paidUntil, `added/${id}`);
    return { technician_id: id, covers_until: subscription.paidUntil, email: outcome };
  }

  async function resendEmail(body: Record<string, unknown>) {
    const id = uuid(body.technician_id, 'Falta el técnico.');
    const account = await backend.getAccount(id);
    const subscription = account?.company_id ? await backend.getSubscription(account.company_id) : null;
    if (!account || !subscription) throw new UserError(404, 'La empresa de este técnico no tiene pagos registrados.');
    const outcome = await sendAccountEmail(account, subscription.paidUntil, `resend/${id}/${crypto.randomUUID()}`);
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
        case 'add_technician':
          return reply(200, await addTechnician(body));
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
