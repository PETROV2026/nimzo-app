import {
  companyLogoBucket,
  formatFolio,
  formDefinitionFor,
  type FormValues,
  reportFilesBucket,
  type ReportPdfImages,
  reportPdfFile,
  reportFileName,
  reportPdfHtml,
  type ReportPdfSnapshot,
  reportPhotoPaths,
} from '@nimzo/shared';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { randomUUID } from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import type { Profile } from '@/auth/session-provider';
import { db } from '@/db/database';
import { uploadReportFile } from '@/forms/signature-files';
import { cachedCompanyLogo } from '@/lib/company-logo-cache';
import { reportError } from '@/lib/monitoring';
import { readCachedProfile } from '@/lib/profile-cache';
import { supabase } from '@/lib/supabase';
import { withTimeout } from '@/lib/sync-errors';
import {
  dataUrl,
  imageMimeType,
  localPhotoSources,
  mapWithLimit,
  pdfAnswers,
  pdfPhotoMaxSide,
  pdfSource,
} from '@/reports/report-pdf-rules';
import { emailStatusFromReply, type ReportEmailStatus } from '@/reports/report-email-rules';
import { reportFolder } from '@/reports/report-rules';
import { type LocalReport, readReport } from '@/reports/reports-db';

export class ReportPdfError extends Error {}

type Technician = {
  name: string;
  phone: string | null;
  email: string | null;
  logoPath: string | null;
};

type PdfContent = {
  formCode: string;
  folio: number;
  answers: unknown;
  signedAt: string;
  snapshot: ReportPdfSnapshot;
  supervisorName: string;
  editedAfterSigning: boolean;
  images: ReportPdfImages;
};

const letter = { width: 612, height: 792 };
const photoBatch = 3;

function savedDirectory() {
  const directory = new Directory(Paths.document, 'report-pdfs');
  directory.create({ idempotent: true, intermediates: true });
  return directory;
}

function savedPdf(reportId: string) {
  return new File(savedDirectory(), `${reportId}.pdf`);
}

export function hasSavedPdf(reportId: string) {
  return savedPdf(reportId).exists;
}

function formNames(code: string) {
  const form = db.getFirstSync<{ name: string; subtitle: string | null }>(
    'select name, subtitle from service_forms where code = ?',
    code,
  );
  return form ?? { name: 'Reporte de servicio', subtitle: null };
}

async function technicianInfo(technicianId: string): Promise<Technician> {
  const profile = readCachedProfile<Partial<Profile>>(technicianId);
  const { data } = await supabase.auth.getSession();
  return {
    name: profile?.fullName?.trim() || 'Técnico',
    phone: profile?.phone ?? null,
    email: data.session?.user.email ?? null,
    logoPath: profile?.logoPath ?? null,
  };
}

async function deviceImage(uri: string | null) {
  if (!uri) return null;
  const file = new File(uri);
  if (!file.exists) return null;
  return dataUrl(imageMimeType(uri), await file.base64());
}

async function download(bucket: string, path: string) {
  const { data, error } = await withTimeout(() =>
    supabase.storage.from(bucket).createSignedUrl(path, 120),
  );
  if (error || !data) return null;
  const file = new File(Paths.cache, `download-${randomUUID()}`);
  try {
    await File.downloadFileAsync(data.signedUrl, file);
    return file;
  } catch {
    if (file.exists) file.delete();
    return null;
  }
}

async function cloudImage(bucket: string, path: string | null) {
  if (!path) return null;
  const file = await download(bucket, path);
  if (!file) return null;
  try {
    return dataUrl(imageMimeType(path), await file.base64());
  } finally {
    file.delete();
  }
}

async function logoImage(path: string | null) {
  const saved = path ? cachedCompanyLogo(path) : null;
  return saved ? deviceImage(saved.uri) : cloudImage(companyLogoBucket, path);
}

async function pdfPhoto(uri: string) {
  if (!new File(uri).exists) return null;
  try {
    const context = ImageManipulator.manipulate(uri, {
      maxWidth: pdfPhotoMaxSide,
      maxHeight: pdfPhotoMaxSide,
    });
    const image = await context.renderAsync().finally(() => context.release());
    const saved = await image
      .saveAsync({ format: SaveFormat.JPEG, compress: 0.7, base64: true })
      .finally(() => image.release());
    new File(saved.uri).delete();
    if (saved.base64) return dataUrl('image/jpeg', saved.base64);
  } catch {
    return deviceImage(uri);
  }
  return deviceImage(uri);
}

async function cloudPhoto(path: string) {
  const file = await download(reportFilesBucket, path);
  if (!file) return null;
  try {
    return await pdfPhoto(file.uri);
  } finally {
    file.delete();
  }
}

async function deviceContent(report: LocalReport, folio: number, technician: Technician) {
  const folder = reportFolder(report);
  const photos = await mapWithLimit(
    localPhotoSources(report.answers, folder),
    photoBatch,
    async ({ path, uri }) => [path, await pdfPhoto(uri)] as const,
  );
  return {
    formCode: report.formCode,
    folio,
    answers: pdfAnswers(report.answers, folder),
    signedAt: report.signedAt ?? report.updatedAt,
    snapshot: (report.snapshot ?? {}) as ReportPdfSnapshot,
    supervisorName: report.signatures.supervisorName,
    editedAfterSigning: report.editedAfterSigning,
    images: {
      logo: await logoImage(technician.logoPath),
      supervisorSignature: await deviceImage(report.signatures.supervisorSignature),
      technicianSignature: await deviceImage(report.signatures.technicianSignature),
      photos: Object.fromEntries(
        photos.filter((entry): entry is [string, string] => Boolean(entry[1])),
      ),
    },
  } satisfies PdfContent;
}

async function cloudContent(report: LocalReport, technician: Technician): Promise<PdfContent> {
  const { data, error } = await withTimeout((signal) =>
    supabase
      .from('reports')
      .select(
        'folio, form_code, answers, snapshot, supervisor_name, supervisor_signature_path, technician_signature_path, signed_at',
      )
      .eq('id', report.id)
      .abortSignal(signal)
      .single(),
  );
  if (error) throw error;
  const paths = reportPhotoPaths(data.answers, `${reportFolder(report)}/`);
  const photos = await mapWithLimit(
    paths,
    photoBatch,
    async (path) => [path, await cloudPhoto(path)] as const,
  );
  return {
    formCode: data.form_code,
    folio: data.folio,
    answers: data.answers,
    signedAt: data.signed_at,
    snapshot: data.snapshot as ReportPdfSnapshot,
    supervisorName: data.supervisor_name,
    editedAfterSigning: false,
    images: {
      logo: await logoImage(technician.logoPath),
      supervisorSignature: await cloudImage(reportFilesBucket, data.supervisor_signature_path),
      technicianSignature: await cloudImage(reportFilesBucket, data.technician_signature_path),
      photos: Object.fromEntries(
        photos.filter((entry): entry is [string, string] => Boolean(entry[1])),
      ),
    },
  };
}

async function printContent(content: PdfContent, technician: Technician, target: File) {
  const definition = formDefinitionFor(content.formCode);
  if (!definition) throw new ReportPdfError('Este formato ya no está disponible.');
  const form = formNames(content.formCode);
  const html = reportPdfHtml({
    definition,
    answers: content.answers as FormValues,
    folio: formatFolio(content.folio),
    formName: form.name,
    formSubtitle: form.subtitle,
    signedAt: content.signedAt,
    snapshot: content.snapshot,
    technician,
    supervisorName: content.supervisorName,
    editedAfterSigning: content.editedAfterSigning,
    images: content.images,
  });
  const { base64 } = await Print.printToFileAsync({ html, ...letter, base64: true });
  if (!base64) throw new Error('expo-print returned no PDF data.');
  if (target.exists) target.delete();
  target.writeSync(base64, { encoding: 'base64' });
  return target;
}

function cloudPdfPath(report: LocalReport) {
  return `${reportFolder(report)}/${reportPdfFile}`;
}

export async function storeReportPdf(report: LocalReport, folio: number) {
  let saved: File;
  try {
    const technician = await technicianInfo(report.technicianId);
    saved = await printContent(
      await deviceContent(report, folio, technician),
      technician,
      savedPdf(report.id),
    );
  } catch (error) {
    reportError(error);
    return false;
  }
  await uploadReportFile(cloudPdfPath(report), saved.uri);
  return true;
}

async function cloudPdf(report: LocalReport) {
  const target = savedPdf(report.id);
  const uploaded = await download(reportFilesBucket, cloudPdfPath(report));
  if (uploaded) {
    if (target.exists) target.delete();
    uploaded.moveSync(target);
    return target;
  }
  const technician = await technicianInfo(report.technicianId);
  const printed = await printContent(await cloudContent(report, technician), technician, target);
  await uploadReportFile(cloudPdfPath(report), printed.uri).catch(() => undefined);
  return printed;
}

async function reportPdf(report: LocalReport, online: boolean) {
  const source = pdfSource({
    hasLocalCopy: hasSavedPdf(report.id),
    isDemo: report.id.startsWith('demo-'),
    online,
  });
  if (source === 'saved-copy') return savedPdf(report.id);
  if (source === 'offline') {
    throw new ReportPdfError('Necesitas conexión para descargar el PDF de este reporte.');
  }
  if (source === 'device') {
    const technician = await technicianInfo(report.technicianId);
    const full = readReport(report.id) ?? report;
    return printContent(
      await deviceContent(full, report.folio ?? 0, technician),
      technician,
      savedPdf(report.id),
    );
  }
  return cloudPdf(report);
}

export async function shareReportPdf(report: LocalReport, online: boolean) {
  const pdf = await reportPdf(report, online);
  const form = formNames(report.formCode);
  const shared = new File(
    Paths.cache,
    reportFileName({
      folio: report.folio ?? 0,
      formName: form.name,
      formSubtitle: form.subtitle,
      clientName: report.snapshot?.client.name,
    }),
  );
  if (shared.exists) shared.delete();
  pdf.copySync(shared);
  await Sharing.shareAsync(shared.uri, {
    mimeType: 'application/pdf',
    dialogTitle: 'Compartir reporte',
  });
}

export function deleteSavedPdf(reportId: string) {
  const saved = savedPdf(reportId);
  if (saved.exists) saved.delete();
}

export async function ensureCloudPdf(report: LocalReport) {
  const path = cloudPdfPath(report);
  const { data: uploaded } = await withTimeout(() =>
    supabase.storage.from(reportFilesBucket).exists(path),
  );
  if (uploaded) return;
  const saved = savedPdf(report.id);
  if (saved.exists) {
    await uploadReportFile(path, saved.uri);
    return;
  }
  const technician = await technicianInfo(report.technicianId);
  const printed = await printContent(await cloudContent(report, technician), technician, saved);
  await uploadReportFile(path, printed.uri);
}

export async function requestReportEmail(reportId: string): Promise<ReportEmailStatus> {
  try {
    const { data, error } = await supabase.functions.invoke('send-report-email', {
      body: { report_id: reportId },
    });
    if (!error) return emailStatusFromReply(200, data);
    if (error instanceof FunctionsHttpError) {
      const body: unknown = await error.context.json().catch(() => null);
      return emailStatusFromReply(error.context.status, body);
    }
    return emailStatusFromReply(0, null);
  } catch {
    return emailStatusFromReply(0, null);
  }
}
