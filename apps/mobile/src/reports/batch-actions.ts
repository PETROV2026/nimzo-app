import type { LocalReport } from '@/reports/reports-db';
import type { SendResult } from '@/reports/send-report';
import { formatFolio } from '../../../../packages/shared/src/report.ts';
import { isFullySigned, reportSection } from './report-rules.ts';

export type BatchReport = Pick<
  LocalReport,
  'id' | 'status' | 'clientId' | 'branchId' | 'snapshot' | 'signatures' | 'sendError'
>;

export type BatchPlan = {
  signable: string[];
  sendable: string[];
  signProblem: string | null;
  sendProblem: string | null;
  summary: string;
  note: string | null;
};

const mixedBranches = 'Para firmar juntos, elige reportes de una misma sucursal.';
const offline = 'Sin conexión: los reportes se quedan en Pendientes hasta que haya internet.';

function readyLabel(count: number) {
  return count === 1 ? '1 listo para enviar' : `${count} listos para enviar`;
}

function skippedNote(ready: number, rejected: number) {
  if (ready > 0 && rejected > 0) {
    return 'Los de «Listo para terminar» se terminan desde el reporte, y los rechazados no se envían en grupo.';
  }
  if (ready > 0) return 'Los de «Listo para terminar» se terminan uno por uno, desde el reporte.';
  if (rejected > 0) return 'Los rechazados no se envían en grupo: ábrelos para ver la causa.';
  return null;
}

export function batchPlan<T extends BatchReport>(
  reports: T[],
  missingFields: (report: T) => number | null,
  online: boolean,
): BatchPlan {
  const signable: T[] = [];
  const sendable: T[] = [];
  let ready = 0;
  let rejected = 0;

  for (const report of reports) {
    if (report.status === 'pending') {
      if (report.sendError === null) sendable.push(report);
      else rejected += 1;
    } else if (
      report.status === 'draft' &&
      reportSection(report, missingFields(report)) === 'pending'
    ) {
      if (isFullySigned(report.signatures)) ready += 1;
      else signable.push(report);
    }
  }

  const branches = new Set(signable.map((report) => `${report.clientId}/${report.branchId}`));
  const signProblem = branches.size > 1 ? mixedBranches : null;
  const sendProblem = sendable.length > 0 && !online ? offline : null;
  const parts = [
    signable.length > 0 ? `${signable.length} por firmar` : null,
    sendable.length > 0 ? readyLabel(sendable.length) : null,
  ].filter(Boolean);

  return {
    signable: signable.map((report) => report.id),
    sendable: sendable.map((report) => report.id),
    signProblem,
    sendProblem,
    summary: parts.length > 0 ? parts.join(' · ') : 'Ninguno se puede firmar ni enviar desde aquí',
    note: signProblem ?? sendProblem ?? skippedNote(ready, rejected),
  };
}

export function selectedLabel(count: number) {
  if (count === 0) return 'Toca los reportes para seleccionarlos';
  return count === 1 ? '1 seleccionado' : `${count} seleccionados`;
}

export type SendRowState = 'waiting' | 'sending' | 'sent' | 'failed';

export function sendRow(result: SendResult | null): { state: 'sent' | 'failed'; detail: string } {
  if (!result) return { state: 'failed', detail: 'Ya no está en Pendientes' };
  switch (result.status) {
    case 'sent':
      return { state: 'sent', detail: `Folio ${formatFolio(result.folio)}` };
    case 'rejected':
      return { state: 'failed', detail: 'Rechazado: ábrelo en Pendientes para ver la causa' };
    case 'unsynced':
      return { state: 'failed', detail: 'No se pudo sincronizar su cliente' };
    case 'demo':
      return { state: 'failed', detail: 'Reporte de prueba: no se envía' };
    default:
      return { state: 'failed', detail: 'No se pudo enviar: se queda en Pendientes' };
  }
}

function couldNotSend(count: number) {
  return count === 1 ? '1 no se pudo enviar' : `${count} no se pudieron enviar`;
}

function stoppedBy(count: number) {
  return count === 1
    ? '1 no se envió porque detuviste el envío'
    : `${count} no se enviaron porque detuviste el envío`;
}

export function sendSummary({
  sent,
  failed,
  stopped,
}: {
  sent: number;
  failed: number;
  stopped: number;
}) {
  const title =
    sent === 0
      ? 'No se envió ningún reporte'
      : sent === 1
        ? '1 reporte enviado'
        : `${sent} reportes enviados`;
  const left = failed + stopped;
  let detail = 'El correo de cada reporte sale solo al cliente de su sucursal.';
  if (failed > 0 && stopped > 0) {
    detail = `${couldNotSend(failed)} y ${stoppedBy(stopped)}. Se quedan en Pendientes.`;
  } else if (left > 0) {
    const what = failed > 0 ? couldNotSend(failed) : stoppedBy(stopped);
    detail = `${what} y ${left === 1 ? 'se queda' : 'se quedan'} en Pendientes.`;
  }
  return { title, detail };
}
