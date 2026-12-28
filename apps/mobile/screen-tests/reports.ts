import { db } from '@/db/database';
import { commentsSectionId } from '@/forms/section-pages';
import { notifyReports, readReport } from '@/reports/reports-db';

const time = '2026-01-15T10:00:00.000Z';

export const comments = 'Todo en orden';

export const completeAnswers = {
  execution_date: '2026-01-15',
  client_observations: [{ observation: 'Fuga en la válvula', status: 'open' }],
  [commentsSectionId]: comments,
};

type SeedReport = {
  answers?: Record<string, unknown>;
  status?: 'draft' | 'pending';
  signed?: boolean;
  technicianSigned?: boolean;
};

export function resetReports() {
  db.execSync(`
    delete from reports;
    insert or replace into clients (id, technician_id, name, created_at, updated_at)
      values ('client', 'technician', 'Hotel Centro', '${time}', '${time}');
    insert or replace into branches (id, technician_id, client_id, name, created_at, updated_at)
      values ('branch', 'technician', 'client', 'Matriz', '${time}', '${time}');
  `);
  notifyReports();
}

export function seedReport({
  answers = {},
  status = 'draft',
  signed = false,
  technicianSigned = signed,
}: SeedReport = {}) {
  db.runSync(
    `insert into reports (id, technician_id, client_id, branch_id, form_code, form_version, status,
       answers, snapshot, supervisor_name, supervisor_signature_uri, technician_signature_uri,
       signed_at, signatures_locked, started_at, updated_at)
     values ('report', 'technician', 'client', 'branch', 'observations_report', 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    status,
    JSON.stringify(answers),
    JSON.stringify({ client: { name: 'Hotel Centro' }, branch: { name: 'Matriz' }, system: null }),
    signed ? 'Ana López' : null,
    signed ? 'file:///supervisor.png' : null,
    technicianSigned ? 'file:///technician.png' : null,
    signed ? time : null,
    status === 'pending' ? 1 : 0,
    time,
    new Date().toISOString(),
  );
  notifyReports();
}

export function savedReport() {
  const row = db.getFirstSync<{ id: string }>('select id from reports');
  return row ? readReport(row.id) : null;
}
