import type { ReportStatus } from '@nimzo/shared';
import { formatFolio } from '../../../../packages/shared/src/report.ts';

const dateTime = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' });

export type ReportCardTone = 'todo' | 'ready' | 'waiting';

export type ReportCardStatus = { tone: ReportCardTone; label: string };

type StatusInput = {
  status: ReportStatus;
  hasTarget: boolean;
  missing: number;
  signed: boolean;
  awaitingSupervisor?: boolean;
  rejected?: boolean;
};

export function reportCardStatus({
  status,
  hasTarget,
  missing,
  signed,
  awaitingSupervisor,
  rejected,
}: StatusInput): ReportCardStatus {
  if (status === 'sent') return { tone: 'ready', label: 'Enviado' };
  if (status === 'pending') {
    return rejected
      ? { tone: 'todo', label: 'Rechazado por el servidor' }
      : { tone: 'ready', label: 'Listo para enviar' };
  }
  if (!hasTarget) return { tone: 'todo', label: 'Falta elegir cliente y sucursal' };
  if (missing > 0) {
    return { tone: 'todo', label: missing === 1 ? 'Falta 1 campo' : `Faltan ${missing} campos` };
  }
  if (awaitingSupervisor) return { tone: 'waiting', label: 'Falta firma del supervisor/cliente' };
  if (!signed) return { tone: 'todo', label: 'Faltan las firmas' };
  return { tone: 'ready', label: 'Listo para terminar' };
}

export function reportRows<T>(items: T[], columns: number): T[][] {
  const perRow = Math.max(1, columns);
  const rows: T[][] = [];
  for (let index = 0; index < items.length; index += perRow) {
    rows.push(items.slice(index, index + perRow));
  }
  return rows;
}

export function folioLabel({ folio }: { folio: number | null }) {
  return folio === null ? '' : `Folio ${formatFolio(folio)}`;
}

export function dateLabel({ status, updatedAt }: { status: ReportStatus; updatedAt: string }) {
  const date = dateTime.format(new Date(updatedAt));
  return status === 'sent' ? `Enviado el ${date}` : `Modificado el ${date}`;
}
