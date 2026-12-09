import { serviceFrequencySchema, type ServiceFrequency } from '@nimzo/shared';
import { useSyncExternalStore } from 'react';
import { db } from '@/db/database';
import { createTableStore } from '@/db/table-store';
import { groupByPackage, sortByFrequency } from '@/service-packages/package-rules';

export type LocalServicePackage = { id: string; branchId: string; frequency: ServiceFrequency };

export type LocalPackageForm = {
  id: string;
  packageId: string;
  formCode: string;
  systemId: string | null;
};

type RemoteRows = readonly Record<string, unknown>[];

const packagesStore = createTableStore((technicianId) =>
  db.getAllSync<LocalServicePackage>(
    `select id, branch_id as branchId, frequency from service_packages
     where technician_id = ? and is_active = 1`,
    technicianId,
  ),
);

const formsStore = createTableStore((technicianId) =>
  db.getAllSync<LocalPackageForm>(
    `select id, package_id as packageId, form_code as formCode, system_id as systemId
     from service_package_forms where technician_id = ?`,
    technicianId,
  ),
);

export function useBranchPackages(technicianId: string, branchId: string) {
  const packages = useSyncExternalStore(packagesStore.subscribe, () =>
    packagesStore.snapshot(technicianId),
  );
  const forms = useSyncExternalStore(formsStore.subscribe, () => formsStore.snapshot(technicianId));
  const ofBranch = packages.filter((item) => item.branchId === branchId);
  return {
    packages: sortByFrequency(ofBranch, serviceFrequencySchema.options),
    forms: groupByPackage(forms),
  };
}

export function replacePackages(technicianId: string, packages: RemoteRows, forms: RemoteRows) {
  db.withTransactionSync(() => {
    db.runSync('delete from service_packages where technician_id = ?', technicianId);
    db.runSync('delete from service_package_forms where technician_id = ?', technicianId);
    for (const row of packages) {
      db.runSync(
        `insert into service_packages (id, technician_id, branch_id, frequency, is_active)
         values (?, ?, ?, ?, ?)`,
        row.id as string,
        technicianId,
        row.branch_id as string,
        row.frequency as string,
        row.is_active ? 1 : 0,
      );
    }
    for (const row of forms) {
      db.runSync(
        `insert into service_package_forms (id, technician_id, package_id, form_code, system_id)
         values (?, ?, ?, ?, ?)`,
        row.id as string,
        technicianId,
        row.package_id as string,
        (row.service_forms as { code: string }).code,
        (row.system_id ?? null) as string | null,
      );
    }
  });
  packagesStore.notify();
  formsStore.notify();
}
