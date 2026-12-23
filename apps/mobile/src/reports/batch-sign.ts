import { db } from '@/db/database';
import { copySignatureFile } from '@/forms/signature-files';
import { deletePhoto } from '@/lib/save-photo';
import { markPending, readReport, saveSignatures } from '@/reports/reports-db';

export type BatchSignInput = {
  supervisorName: string;
  supervisorSignature: string;
  technicianSignature: string | null;
};

export function signAndFinish(ids: string[], input: BatchSignInput) {
  const finished: string[] = [];
  db.withTransactionSync(() => {
    for (const id of ids) {
      const report = readReport(id);
      if (!report || report.status !== 'draft') continue;
      const technicianSignature =
        report.signatures.technicianSignature ??
        (input.technicianSignature ? copySignatureFile(input.technicianSignature) : null);
      if (!technicianSignature) continue;
      const supervisorSignature = copySignatureFile(input.supervisorSignature);
      const saved = saveSignatures(id, {
        supervisorName: input.supervisorName,
        supervisorSignature,
        technicianSignature,
      });
      if (!saved) {
        deletePhoto(supervisorSignature);
        continue;
      }
      if (markPending(id)) finished.push(id);
    }
  });
  deletePhoto(input.supervisorSignature);
  if (input.technicianSignature) deletePhoto(input.technicianSignature);
  return finished;
}
