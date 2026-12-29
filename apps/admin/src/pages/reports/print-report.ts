import {
  companyLogoBucket,
  type FormDefinition,
  type FormValues,
  formatFolio,
  reportFilesBucket,
  type ReportPdfSnapshot,
  reportDocumentTitle,
  reportPdfHtml,
  reportFolder,
  reportPhotoPaths,
} from '@nimzo/shared';

import { supabase } from '@/lib/supabase';
import { signedUrlSeconds } from '@/lib/use-signed-urls';

import type { ReportDetail } from './show';

async function signedUrls(bucket: string, paths: string[]) {
  if (paths.length === 0) return new Map<string, string>();
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrls(paths, signedUrlSeconds);
  if (error) throw error;
  return new Map(
    data.flatMap((item) =>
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
  const snapshot = report.snapshot as ReportPdfSnapshot;
  const photoPaths = reportPhotoPaths(answers, reportFolder(report));
  const logoPath = report.technician?.company?.logo_path ?? null;
  const [files, logos] = await Promise.all([
    signedUrls(reportFilesBucket, [
      report.supervisor_signature_path,
      report.technician_signature_path,
      ...photoPaths,
    ]),
    signedUrls(companyLogoBucket, logoPath ? [logoPath] : []),
  ]);

  const supervisorSignature = files.get(report.supervisor_signature_path);
  const technicianSignature = files.get(report.technician_signature_path);
  if (!supervisorSignature || !technicianSignature) throw new Error('Faltan las firmas');

  const folio = formatFolio(report.folio);
  const clientName = snapshot.client?.name;

  const html = reportPdfHtml({
    definition,
    answers,
    folio,
    formName: report.form?.name ?? report.form_code,
    formSubtitle: report.form?.subtitle ?? null,
    signedAt: report.signed_at,
    snapshot,
    technician: {
      name: report.technician?.full_name ?? 'Técnico',
      phone: report.technician?.phone ?? null,
      email: report.technician?.email ?? null,
    },
    supervisorName: report.supervisor_name,
    images: {
      logo: logoPath ? (logos.get(logoPath) ?? null) : null,
      supervisorSignature,
      technicianSignature,
      photos: Object.fromEntries(
        photoPaths.flatMap((path) => {
          const url = files.get(path);
          return url ? [[path, url]] : [];
        }),
      ),
    },
  });

  await printHtml(
    html,
    reportDocumentTitle({
      folio: report.folio,
      formName: report.form?.name ?? report.form_code,
      formSubtitle: report.form?.subtitle ?? null,
      clientName,
    }),
  );
}
