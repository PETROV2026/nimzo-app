import { formatFolio } from '../../../../packages/shared/src/report.ts';

export type ReportSent = { id: number; folio: number };

let current: ReportSent | null = null;
let lastId = 0;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

export function showReportSent(folio: number) {
  lastId += 1;
  current = { id: lastId, folio };
  notify();
}

export function dismissReportSent() {
  current = null;
  notify();
}

export function currentReportSent() {
  return current;
}

export function subscribeReportSent(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function reportSentAnnouncement(folio: number) {
  return `Reporte enviado. Folio ${formatFolio(folio)}.`;
}
