import { isFakeDomain, noticeEmail, type NoticeKind } from '../_shared/account-email.ts';
import { subscriptionStage } from '../_shared/subscription-dates.ts';

export type JobSubscription = {
  technician_id: string;
  paid_until: string;
  notice: NoticeKind | null;
  deactivated_at: string | null;
  email: string;
  full_name: string;
  is_active: boolean;
};

export type Billing = {
  price: number;
  bank: string;
  beneficiary: string;
  clabe: string;
  whatsapp: string;
};

export type JobEmail = {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  idempotencyKey: string;
};

export type JobsBackend = {
  listSubscriptions(): Promise<JobSubscription[]>;
  getBilling(): Promise<Billing | null>;
  saveNotice(technicianId: string, notice: NoticeKind): Promise<void>;
  markDeactivated(technicianId: string): Promise<void>;
  sendEmail(email: JobEmail): Promise<void>;
  today(): string;
};

export type JobsSettings = { jobSecret: string; panelUrl: string; fromAddress: string };

const noticeOrder: NoticeKind[] = ['due_30', 'due_7', 'expired', 'deactivated'];

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function sameText(a: string, b: string) {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i += 1) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

function configured(billing: Billing | null): billing is Billing {
  return Boolean(billing && billing.bank && billing.beneficiary && billing.clabe && billing.whatsapp);
}

export function createHandler(backend: JobsBackend, settings: JobsSettings) {
  const panelUrl = settings.panelUrl.replace(/\/+$/, '');

  return async function handle(request: Request): Promise<Response> {
    if (request.method !== 'POST') return json(405, { error: 'Method not allowed.' });
    const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
    if (!settings.jobSecret || !sameText(token, settings.jobSecret)) return json(401, { error: 'Unauthorized.' });

    const billing = await backend.getBilling();
    if (!configured(billing)) {
      console.warn(JSON.stringify({ message: 'Subscription jobs skipped: billing settings are incomplete' }));
      return json(503, { error: 'Billing settings are incomplete.' });
    }

    const today = backend.today();
    const result = { processed: 0, notices: 0, deactivated: 0, failed: 0 };

    for (const subscription of await backend.listSubscriptions()) {
      result.processed += 1;
      if (!subscription.is_active && !subscription.deactivated_at) continue;
      const stage = subscriptionStage(subscription.paid_until, today);
      if (stage === 'current') continue;
      const alreadySent = subscription.notice ? noticeOrder.indexOf(subscription.notice) : -1;
      if (noticeOrder.indexOf(stage) <= alreadySent) continue;

      try {
        if (stage === 'deactivated' && !subscription.deactivated_at) {
          await backend.markDeactivated(subscription.technician_id);
          result.deactivated += 1;
        }
        if (!isFakeDomain(subscription.email)) {
          const message = `Hola, envío mi comprobante de pago de la suscripción a Nimzo. Correo: ${subscription.email}`;
          const content = noticeEmail({
            kind: stage,
            fullName: subscription.full_name,
            paidUntil: subscription.paid_until,
            billing: {
              price: billing.price,
              bank: billing.bank,
              beneficiary: billing.beneficiary,
              clabe: billing.clabe,
              whatsappUrl: `https://wa.me/52${billing.whatsapp}?text=${encodeURIComponent(message)}`,
              contractUrl: `${panelUrl}/contratar`,
            },
          });
          await backend.sendEmail({
            from: settings.fromAddress,
            to: subscription.email,
            ...content,
            idempotencyKey: `notice/${subscription.technician_id}/${subscription.paid_until}/${stage}`,
          });
        }
        await backend.saveNotice(subscription.technician_id, stage);
        result.notices += 1;
      } catch (error) {
        result.failed += 1;
        console.warn(
          JSON.stringify({
            message: 'Subscription notice failed',
            technician: subscription.technician_id,
            stage,
            error: error instanceof Error ? error.message : String(error),
          }),
        );
      }
    }

    return json(200, result);
  };
}
