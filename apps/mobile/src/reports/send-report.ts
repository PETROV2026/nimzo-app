import { describeDatabaseError, type TablesInsert } from '@nimzo/shared';
import { File } from 'expo-file-system';
import { syncClients, targetSyncState } from '@/clients/clients-sync';
import { uploadReportFile, uploadReportSignatures } from '@/forms/signature-files';
import { reportError } from '@/lib/monitoring';
import { supabase } from '@/lib/supabase';
import { isServerError, syncErrorToReport, withTimeout } from '@/lib/sync-errors';
import {
  photoFiles,
  reportFolder,
  type ReportInsert,
  reportInsert,
  sendOutcome,
} from '@/reports/report-rules';
import { syncReportEmails } from '@/reports/report-email-sync';
import { storeReportPdf } from '@/reports/report-pdf';
import { type LocalReport, markRejected, markSent } from '@/reports/reports-db';

export type SendResult =
  | { status: 'sent'; folio: number }
  | { status: 'rejected'; cause: string }
  | { status: 'unsynced' }
  | { status: 'retry' }
  | { status: 'demo' };

async function serviceFormId(code: string) {
  const { data, error } = await withTimeout((signal) =>
    supabase.from('service_forms').select('id').eq('code', code).abortSignal(signal).maybeSingle(),
  );
  if (error) throw error;
  return data?.id ?? null;
}

function uploadPhotos(report: LocalReport) {
  const folder = reportFolder(report);
  return Promise.all(
    photoFiles(report.answers).map((uri) =>
      uploadReportFile(`${folder}/${new File(uri).name}`, uri),
    ),
  );
}

async function insertReport(row: ReportInsert) {
  const { data, error } = await withTimeout((signal) =>
    supabase
      .from('reports')
      .insert(row as TablesInsert<'reports'>)
      .select('folio')
      .abortSignal(signal)
      .single(),
  );
  if (!error) return data.folio;
  if (sendOutcome(error) !== 'sent') throw error;
  const existing = await withTimeout((signal) =>
    supabase.from('reports').select('folio').eq('id', row.id).abortSignal(signal).single(),
  );
  if (existing.error) throw existing.error;
  return existing.data.folio;
}

function reject(id: string, cause: string): SendResult {
  markRejected(id, cause);
  return { status: 'rejected', cause };
}

export async function sendReport(report: LocalReport): Promise<SendResult> {
  if (report.id.startsWith('demo-')) return { status: 'demo' };
  const { supervisorSignature, technicianSignature } = report.signatures;
  if (!supervisorSignature || !technicianSignature) {
    return reject(report.id, 'Faltan las firmas.');
  }
  const files = [supervisorSignature, technicianSignature, ...photoFiles(report.answers)];
  if (files.some((uri) => !new File(uri).exists)) {
    return reject(report.id, 'Falta una foto o una firma en este dispositivo.');
  }
  try {
    if (targetSyncState(report) === 'pending') await syncClients(report.technicianId);
    const target = targetSyncState(report);
    if (target === 'rejected') return { status: 'unsynced' };
    if (target === 'pending') return { status: 'retry' };
    const formId = await serviceFormId(report.formCode);
    if (formId === null) return reject(report.id, 'Este formato ya no está disponible.');
    const [signaturePaths] = await Promise.all([
      uploadReportSignatures(report.technicianId, report.id, {
        supervisorSignature,
        technicianSignature,
      }),
      uploadPhotos(report),
    ]);
    const row = reportInsert(report, { serviceFormId: formId, ...signaturePaths });
    if (!row) return reject(report.id, 'Al reporte le faltan datos.');
    const folio = await insertReport(row);
    await storeReportPdf(report, folio);
    markSent(report.id, folio);
    void syncReportEmails(report.technicianId, true);
    return { status: 'sent', folio };
  } catch (error) {
    const problem = syncErrorToReport(error, 'Report send');
    if (problem) reportError(problem);
    if (isServerError(error) && sendOutcome(error) === 'rejected') {
      return reject(report.id, describeDatabaseError(error));
    }
    return { status: 'retry' };
  }
}
