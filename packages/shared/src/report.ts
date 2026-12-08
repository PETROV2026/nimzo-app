import { z } from 'zod';

import type { Tables } from './database.types';

export const reportStatusSchema = z.enum(['draft', 'pending', 'sent']);

export type ReportStatus = z.infer<typeof reportStatusSchema>;

export const reportStatusLabels: Record<ReportStatus, string> = {
  draft: 'Activo',
  pending: 'Pendiente',
  sent: 'Enviado',
};

export type Report = Tables<'reports'>;

export type ReportDelivery = Tables<'report_deliveries'>;

export type ReportDeliveryStatus = ReportDelivery['status'];

export const reportDeliveryStatusLabels: Record<ReportDeliveryStatus, string> = {
  sending: 'Enviando',
  sent: 'Enviado',
  failed: 'No se pudo enviar',
};

export function formatFolio(folio: number): string {
  return String(folio).padStart(6, '0');
}

export type ReportFileNameInput = {
  folio: number;
  formName: string;
  formSubtitle: string | null;
  clientName: string | null | undefined;
};

function fileText(text: string | null | undefined) {
  return (text ?? '')
    .replace(/[\\/:*?"<>|\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function reportDocumentTitle({
  folio,
  formName,
  formSubtitle,
  clientName,
}: ReportFileNameInput) {
  const form = fileText(formName);
  const parts = [
    `Reporte de servicio ${formatFolio(folio)}`,
    form && formSubtitle?.trim() ? `${form} (${fileText(formSubtitle)})` : form,
    fileText(clientName),
  ].filter(Boolean);
  return parts.join(' - ').slice(0, 150).trim();
}

export function reportFileName(input: ReportFileNameInput) {
  return `${reportDocumentTitle(input)}.pdf`;
}

export const reportFilesBucket = 'report-files';

export const reportPdfFile = 'report.pdf';
