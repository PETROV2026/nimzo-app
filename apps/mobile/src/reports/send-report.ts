import { File } from 'expo-file-system';
import { hasPendingUploads, syncClients } from '@/clients/clients-sync';
import { uploadReportFile, uploadReportSignatures } from '@/forms/signature-files';
import { reportError } from '@/lib/monitoring';
import { supabase } from '@/lib/supabase';
import { isServerError, syncErrorToReport, withTimeout } from '@/lib/sync-errors';
import { photoFiles, reportFolder, reportInsert, sendOutcome } from '@/reports/report-rules';
import { type LocalReport, markRejected, markSent } from '@/reports/reports-db';

export type SendResult =
  | { status: 'sent'; folio: number }
  | { status: 'rejected'; cause: string }
  | { status: 'retry' }
  | { status: 'demo' };

async function serviceFormId(code: string) {
  const { data, error } = await withTimeout((signal) =>
    supabase.from('service_forms').select('id').eq('code', code).abortSignal(signal).single(),
  );
  if (error) throw error;
  return data.id;
}

function uploadPhotos(report: LocalReport) {
  const folder = reportFolder(report);
  return Promise.all(
    photoFiles(report.answers).map((uri) =>
      uploadReportFile(`${folder}/${new File(uri).name}`, uri),
    ),
  );
}

async function insertReport(row: NonNullable<ReturnType<typeof reportInsert>>) {
  const { data, error } = await withTimeout((signal) =>
    supabase.from('reports').insert(row).select('folio').abortSignal(signal).single(),
  );
  if (!error) return data.folio;
  if (sendOutcome(error) !== 'sent') throw error;
  const existing = await withTimeout((signal) =>
    supabase.from('reports').select('folio').eq('id', row.id).abortSignal(signal).single(),
  );
  if (existing.error) throw existing.error;
  return existing.data.folio;
}

export async function sendReport(report: LocalReport): Promise<SendResult> {
  if (report.id.startsWith('demo-')) return { status: 'demo' };
  try {
    if (hasPendingUploads(report.technicianId)) await syncClients(report.technicianId);
    if (hasPendingUploads(report.technicianId)) return { status: 'retry' };
    const { supervisorSignature, technicianSignature } = report.signatures;
    if (!supervisorSignature || !technicianSignature) {
      throw new Error('Pending report without signatures');
    }
    const [formId, signaturePaths] = await Promise.all([
      serviceFormId(report.formCode),
      uploadReportSignatures(report.technicianId, report.id, {
        supervisorSignature,
        technicianSignature,
      }),
      uploadPhotos(report),
    ]);
    const row = reportInsert(report, { serviceFormId: formId, ...signaturePaths });
    if (!row) throw new Error('Pending report without snapshot or signature date');
    const folio = await insertReport(row);
    markSent(report.id, folio, row.answers);
    return { status: 'sent', folio };
  } catch (error) {
    const problem = syncErrorToReport(error, 'Report send');
    if (problem) reportError(problem);
    if (isServerError(error) && sendOutcome(error) === 'rejected') {
      markRejected(report.id, error.message);
      return { status: 'rejected', cause: error.message };
    }
    return { status: 'retry' };
  }
}
