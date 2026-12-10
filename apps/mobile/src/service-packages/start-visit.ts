import type { LocalBranch } from '@/clients/branches-db';
import type { LocalClient } from '@/clients/clients-db';
import type { LocalSystem } from '@/clients/systems-db';
import { db } from '@/db/database';
import { createSignatures } from '@/forms/signatures-block';
import { createReport, saveSignatures } from '@/reports/reports-db';
import type { VisitReport } from '@/service-packages/package-rules';

type VisitOptions = {
  technicianId: string;
  client: LocalClient;
  branch: LocalBranch;
  packageId: string;
  reports: readonly VisitReport<LocalSystem>[];
  profileSignaturePath: string | null;
};

export function startVisit({
  technicianId,
  client,
  branch,
  packageId,
  reports,
  profileSignaturePath,
}: VisitOptions) {
  db.withTransactionSync(() => {
    for (const report of reports) {
      const id = createReport({
        technicianId,
        form: { code: report.formCode, version: report.version },
        client,
        branch,
        system: report.system,
        packageId,
      });
      const signatures = createSignatures(profileSignaturePath);
      if (signatures.technicianSignature) saveSignatures(id, signatures);
    }
  });
}
