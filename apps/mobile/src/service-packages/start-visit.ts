import type { LocalBranch } from '@/clients/branches-db';
import type { LocalClient } from '@/clients/clients-db';
import type { LocalSystem } from '@/clients/systems-db';
import { db } from '@/db/database';
import { createReport } from '@/reports/reports-db';
import type { VisitReport } from '@/service-packages/package-rules';

type VisitOptions = {
  technicianId: string;
  client: LocalClient;
  branch: LocalBranch;
  packageId: string;
  reports: readonly VisitReport<LocalSystem>[];
};

export function startVisit({ technicianId, client, branch, packageId, reports }: VisitOptions) {
  db.withTransactionSync(() => {
    for (const report of reports) {
      createReport({
        technicianId,
        form: { code: report.formCode, version: report.version },
        client,
        branch,
        system: report.system,
        packageId,
      });
    }
  });
  return reports.length;
}
