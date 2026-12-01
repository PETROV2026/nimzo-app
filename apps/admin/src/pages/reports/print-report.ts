import {
  companyLogoBucket,
  type FormDefinition,
  type FormValues,
  formatFolio,
  reportFilesBucket,
  type ReportPdfSnapshot,
  reportPdfHtml,
  reportPhotoKeys,
} from '@nimzo/shared';

import { supabase } from '@/lib/supabase';
import { signedUrlSeconds } from '@/lib/use-signed-urls';

import type { ReportDetail } from './show';

async function signedUrls(bucket: string, paths: string[]) {
  if (paths.length === 0) return new Map<string, string>();
  const { data } = await supabase.storage.from(bucket).createSignedUrls(paths, signedUrlSeconds);
  return new Map(
    (data ?? []).flatMap((item) =>
      item.path && item.signedUrl ? [[item.path, item.signedUrl] as const] : [],
    ),
  );
}

function printHtml(html: string, title: string) {
  return new Promise<void>((resolve) => {
    const frame = document.createElement('iframe');
    frame.className = 'visually-hidden';
    frame.setAttribute('aria-hidden', 'true');
    frame.onload = () => {
      const previousTitle = document.title;
      document.title = title;
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
      setTimeout(() => {
        document.title = previousTitle;
        frame.remove();
        resolve();
      }, 1000);
    };
    frame.srcdoc = html;
    document.body.append(frame);
  });
}

export async function printReport(report: ReportDetail, definition: FormDefinition) {
  const answers = report.answers as FormValues;
  const photoPaths = reportPhotoKeys(answers);
  const logoPath = report.technician?.logo_path ?? null;
  const [files, logos] = await Promise.all([
    signedUrls(reportFilesBucket, [
      report.supervisor_signature_path,
      report.technician_signature_path,
      ...photoPaths,
    ]),
    signedUrls(companyLogoBucket, logoPath ? [logoPath] : []),
  ]);

  const folio = formatFolio(report.folio);
  const clientName = (report.snapshot as ReportPdfSnapshot).client?.name;

  const html = reportPdfHtml({
    definition,
    answers,
    folio: formatFolio(report.folio),
    formName: report.form?.name ?? report.form_code,
    formSubtitle: report.form?.subtitle ?? null,
    sentAt: report.sent_at,
    signedAt: report.signed_at,
    snapshot: report.snapshot as ReportPdfSnapshot,
    technician: {
      name: report.technician?.full_name ?? 'Técnico',
      phone: report.technician?.phone ?? null,
      email: report.technician?.email ?? null,
    },
    supervisorName: report.supervisor_name,
    images: {
      logo: logoPath ? (logos.get(logoPath) ?? null) : null,
      supervisorSignature: files.get(report.supervisor_signature_path) ?? null,
      technicianSignature: files.get(report.technician_signature_path) ?? null,
      photos: Object.fromEntries(
        photoPaths.flatMap((path) => {
          const url = files.get(path);
          return url ? [[path, url]] : [];
        }),
      ),
    },
  });

  await printHtml(html, clientName ? `Reporte ${folio} - ${clientName}` : `Reporte ${folio}`);
}
