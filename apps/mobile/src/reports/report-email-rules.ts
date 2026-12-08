export type ReportEmailStatus = 'pending' | 'sending' | 'sent' | 'failed';

export type CloudDelivery = {
  status: 'sending' | 'sent' | 'failed';
  attempts: number;
  lastAttemptAt: string;
};

export type EmailStep = { status: ReportEmailStatus; attempts: number; send: boolean };

export type EmailBadge = { tone: 'ready' | 'waiting' | 'todo'; label: string };

export const maxEmailAttempts = 5;

const busyMs = 2 * 60_000;
export const emailCheckIntervalMs = 5 * 60_000;

export function nextEmailStep(delivery: CloudDelivery | null, now: number): EmailStep {
  if (!delivery) return { status: 'pending', attempts: 0, send: true };
  const { status, attempts } = delivery;
  if (status === 'sent') return { status, attempts, send: false };
  if (status === 'sending') {
    return { status, attempts, send: now - Date.parse(delivery.lastAttemptAt) > busyMs };
  }
  return { status, attempts, send: attempts < maxEmailAttempts };
}

export function emailStatusFromReply(httpStatus: number, body: unknown): ReportEmailStatus {
  if (httpStatus === 0) return 'pending';
  const status = typeof body === 'object' && body !== null && 'status' in body ? body.status : null;
  if (httpStatus === 200 && status === 'sent') return 'sent';
  if (httpStatus === 409) return 'sending';
  return 'failed';
}

export function emailBadge(status: ReportEmailStatus | null, attempts: number): EmailBadge | null {
  if (!status) return null;
  if (status === 'sent') return { tone: 'ready', label: 'Correo enviado' };
  if (status === 'sending') return { tone: 'waiting', label: 'Enviando correo' };
  if (status === 'failed' && attempts >= maxEmailAttempts) {
    return { tone: 'todo', label: 'Correo no enviado' };
  }
  return { tone: 'waiting', label: 'Correo pendiente' };
}

export function emailCheckDue(lastCheckAt: number | null, now: number, force = false) {
  return force || lastCheckAt === null || now - lastCheckAt >= emailCheckIntervalMs;
}
