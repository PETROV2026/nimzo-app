import type { LocalReportStatus } from './report-rules.ts';

export type ReportCardTone = 'todo' | 'ready';

export type ReportCardStatus = { tone: ReportCardTone; label: string };

type StatusInput = {
  status: LocalReportStatus;
  hasTarget: boolean;
  missing: number;
  signed: boolean;
};

export function reportCardStatus({
  status,
  hasTarget,
  missing,
  signed,
}: StatusInput): ReportCardStatus {
  if (status === 'pending') return { tone: 'ready', label: 'Listo para enviar' };
  if (!hasTarget) return { tone: 'todo', label: 'Falta elegir cliente y sucursal' };
  if (missing > 0) {
    return { tone: 'todo', label: missing === 1 ? 'Falta 1 campo' : `Faltan ${missing} campos` };
  }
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
