import type { ReportStatus } from '@nimzo/shared';
import { useSyncExternalStore } from 'react';
import { randomUUID } from 'expo-crypto';
import type { LocalBranch } from '@/clients/branches-db';
import type { LocalClient } from '@/clients/clients-db';
import type { LocalSystem } from '@/clients/systems-db';
import { db } from '@/db/database';
import { createRowCache } from '@/db/row-cache';
import { createTableStore } from '@/db/table-store';
import type { SignaturesValue } from '@/forms/signatures-block';
import { deletePhoto } from '@/lib/save-photo';
import type { ReportEmailStatus } from '@/reports/report-email-rules';
import {
  buildSnapshot,
  isFullySigned,
  parseAnswers,
  parseSnapshot,
  photoFiles,
  type ReportSnapshot,
  selectionProblem,
  unusedSignatureFiles,
} from '@/reports/report-rules';

export type LocalReport = {
  id: string;
  technicianId: string;
  clientId: string;
  branchId: string;
  systemId: string | null;
  servicePackageId: string | null;
  formCode: string;
  formVersion: number;
  status: ReportStatus;
  answers: Record<string, unknown>;
  snapshot: ReportSnapshot | null;
  signatures: SignaturesValue;
  startedAt: string;
  updatedAt: string;
  signedAt: string | null;
  folio: number | null;
  sendError: string | null;
  emailStatus: ReportEmailStatus | null;
  emailAttempts: number;
  signaturesLocked: boolean;
  editedAfterSigning: boolean;
};

type ReportRow = {
  id: string;
  technician_id: string;
  client_id: string;
  branch_id: string;
  system_id: string | null;
  service_package_id: string | null;
  form_code: string;
  form_version: number;
  status: ReportStatus;
  answers: string;
  snapshot: string;
  supervisor_name: string | null;
  supervisor_signature_uri: string | null;
  technician_signature_uri: string | null;
  started_at: string;
  updated_at: string;
  signed_at: string | null;
  folio: number | null;
  send_error: string | null;
  email_status: ReportEmailStatus | null;
  email_attempts: number;
  signatures_locked: number;
  edited_after_signing: number;
};

type NewReport = {
  technicianId: string;
  form: { code: string; version: number };
  client: LocalClient;
  branch: LocalBranch;
  system: LocalSystem | null;
  packageId: string | null;
};

function fromRow(row: ReportRow): LocalReport {
  return {
    id: row.id,
    technicianId: row.technician_id,
    clientId: row.client_id,
    branchId: row.branch_id,
    systemId: row.system_id,
    servicePackageId: row.service_package_id,
    formCode: row.form_code,
    formVersion: row.form_version,
    status: row.status,
    answers: parseAnswers(row.answers),
    snapshot: parseSnapshot(row.snapshot),
    signatures: {
      supervisorName: row.supervisor_name ?? '',
      supervisorSignature: row.supervisor_signature_uri,
      technicianSignature: row.technician_signature_uri,
    },
    startedAt: row.started_at,
    updatedAt: row.updated_at,
    signedAt: row.signed_at,
    folio: row.folio,
    sendError: row.send_error,
    emailStatus: row.email_status,
    emailAttempts: row.email_attempts,
    signaturesLocked: row.signatures_locked === 1,
    editedAfterSigning: row.edited_after_signing === 1,
  };
}

const listColumns = `id, technician_id, client_id, branch_id, system_id, service_package_id,
  form_code, form_version, status, '{}' as answers, snapshot, supervisor_name,
  supervisor_signature_uri, technician_signature_uri, started_at, updated_at, signed_at, folio,
  send_error, email_status, email_attempts, signatures_locked, edited_after_signing`;

function statusStore(status: ReportStatus) {
  const columns = status === 'draft' ? '*' : listColumns;
  const rows = createRowCache<ReportRow, LocalReport>(
    (row) => row.id,
    (row) => `${row.updated_at}|${row.email_status ?? ''}|${row.email_attempts}`,
    fromRow,
  );
  return createTableStore((technicianId) =>
    rows.map(
      db.getAllSync<ReportRow>(
        `select ${columns} from reports where technician_id = ? and status = ? order by updated_at desc`,
        technicianId,
        status,
      ),
    ),
  );
}

const stores: Record<ReportStatus, ReturnType<typeof statusStore>> = {
  draft: statusStore('draft'),
  pending: statusStore('pending'),
  sent: statusStore('sent'),
};

type StatusCount = { status: ReportStatus; count: number };

const countStore = createTableStore((technicianId) =>
  db.getAllSync<StatusCount>(
    'select status, count(*) as count from reports where technician_id = ? group by status',
    technicianId,
  ),
);

export function notifyReports(...statuses: ReportStatus[]) {
  if (statuses.length === 0) {
    for (const store of Object.values(stores)) store.notify();
    countStore.notify();
    return;
  }
  for (const status of statuses) stores[status].notify();
}

export function useReports(technicianId: string, status: ReportStatus) {
  const store = stores[status];
  return useSyncExternalStore(store.subscribe, () => store.snapshot(technicianId));
}

export function useReportCounts(technicianId: string) {
  const rows = useSyncExternalStore(countStore.subscribe, () => countStore.snapshot(technicianId));
  const count = (status: ReportStatus) => rows.find((row) => row.status === status)?.count ?? 0;
  return { draft: count('draft'), pending: count('pending'), sent: count('sent') };
}

const newestFirst = (a: LocalReport, b: LocalReport) => b.updatedAt.localeCompare(a.updatedAt);

export function useBranchReports(technicianId: string, branchId: string) {
  const drafts = useReports(technicianId, 'draft');
  const pending = useReports(technicianId, 'pending');
  const sent = useReports(technicianId, 'sent');
  const ofBranch = (report: LocalReport) => report.branchId === branchId;
  return {
    pending: [...drafts, ...pending].filter(ofBranch).sort(newestFirst),
    sent: sent.filter(ofBranch),
  };
}

export function readReport(id: string) {
  const row = db.getFirstSync<ReportRow>('select * from reports where id = ?', id);
  return row ? fromRow(row) : null;
}

export function readBranchReports(technicianId: string, branchId: string) {
  return db
    .getAllSync<ReportRow>(
      'select * from reports where technician_id = ? and branch_id = ? order by updated_at desc',
      technicianId,
      branchId,
    )
    .map(fromRow);
}

function now() {
  return new Date().toISOString();
}

function deleteReportFiles(report: LocalReport) {
  for (const uri of unusedSignatureFiles(report.signatures, null)) deletePhoto(uri);
  for (const uri of photoFiles(report.answers)) deletePhoto(uri);
}

export function createReport({ technicianId, form, client, branch, system, packageId }: NewReport) {
  const problem = selectionProblem(client, branch, system);
  if (problem) throw new Error(problem);
  const id = randomUUID();
  const time = now();
  db.runSync(
    `insert into reports (id, technician_id, client_id, branch_id, system_id, service_package_id,
       form_code, form_version, snapshot, started_at, updated_at)
     values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    technicianId,
    client.id,
    branch.id,
    system?.id ?? null,
    packageId,
    form.code,
    form.version,
    JSON.stringify(buildSnapshot(client, branch, system)),
    time,
    time,
  );
  notifyReports();
  return id;
}

export function changeTarget(
  id: string,
  { client, branch, system }: Pick<NewReport, 'client' | 'branch' | 'system'>,
) {
  const problem = selectionProblem(client, branch, system);
  if (problem) throw new Error(problem);
  const result = db.runSync(
    `update reports set client_id = ?, branch_id = ?, system_id = ?, snapshot = ?, updated_at = ?
     where id = ? and status = 'draft'`,
    client.id,
    branch.id,
    system?.id ?? null,
    JSON.stringify(buildSnapshot(client, branch, system)),
    now(),
    id,
  );
  if (result.changes === 0) return false;
  notifyReports('draft');
  return true;
}

export function saveAnswers(id: string, answers: Record<string, unknown>) {
  const result = db.runSync(
    "update reports set answers = ?, updated_at = ? where id = ? and status = 'draft'",
    JSON.stringify(answers),
    now(),
    id,
  );
  if (result.changes === 0) return false;
  notifyReports('draft');
  return true;
}

export function saveSignatures(id: string, signatures: SignaturesValue) {
  const before = readReport(id);
  if (!before || before.status !== 'draft') return false;
  const time = now();
  const signed = isFullySigned(signatures);
  const sameSignatures =
    before.signatures.supervisorSignature === signatures.supervisorSignature &&
    before.signatures.technicianSignature === signatures.technicianSignature;
  const signedAt = signed ? (sameSignatures && before.signedAt ? before.signedAt : time) : null;
  const result = db.runSync(
    `update reports set supervisor_name = ?, supervisor_signature_uri = ?,
       technician_signature_uri = ?, signed_at = ?, updated_at = ?,
       edited_after_signing = case when supervisor_signature_uri is ? then edited_after_signing else 0 end
     where id = ? and status = 'draft' and signatures_locked = 0`,
    signatures.supervisorName.trim() || null,
    signatures.supervisorSignature,
    signatures.technicianSignature,
    signedAt,
    time,
    signatures.supervisorSignature,
    id,
  );
  if (result.changes === 0) return false;
  for (const uri of unusedSignatureFiles(before.signatures, signatures)) deletePhoto(uri);
  notifyReports('draft');
  return true;
}

export function saveSupervisorName(id: string, name: string) {
  const result = db.runSync(
    "update reports set supervisor_name = ?, updated_at = ? where id = ? and status = 'draft'",
    name.trim() || null,
    now(),
    id,
  );
  if (result.changes === 0) return false;
  notifyReports('draft');
  return true;
}

export function markEditedAfterSigning(id: string) {
  const result = db.runSync(
    "update reports set edited_after_signing = 1, updated_at = ? where id = ? and status = 'draft'",
    now(),
    id,
  );
  if (result.changes === 0) return false;
  notifyReports('draft');
  return true;
}

export function markPending(id: string) {
  const result = db.runSync(
    "update reports set status = 'pending', signatures_locked = 1, updated_at = ? where id = ? and status = 'draft' and signed_at is not null",
    now(),
    id,
  );
  if (result.changes === 0) return false;
  notifyReports();
  return true;
}

export function reopen(id: string) {
  const newId = randomUUID();
  const result = db.runSync(
    `update reports set id = ?, status = 'draft', send_error = null, updated_at = ?
     where id = ? and status = 'pending'`,
    newId,
    now(),
    id,
  );
  if (result.changes === 0) return null;
  notifyReports();
  return newId;
}

export function deleteDraft(id: string) {
  const before = readReport(id);
  const result = db.runSync("delete from reports where id = ? and status = 'draft'", id);
  if (result.changes === 0) return false;
  if (before) deleteReportFiles(before);
  notifyReports();
  return true;
}

export function markSent(id: string, folio: number) {
  const before = readReport(id);
  const result = db.runSync(
    `update reports set status = 'sent', folio = ?, send_error = null, email_status = 'pending',
       supervisor_signature_uri = null, technician_signature_uri = null, updated_at = ?
     where id = ? and status = 'pending'`,
    folio,
    now(),
    id,
  );
  if (result.changes === 0) return false;
  if (before) deleteReportFiles(before);
  notifyReports();
  return true;
}

export function markRejected(id: string, cause: string) {
  const result = db.runSync(
    "update reports set send_error = ?, updated_at = ? where id = ? and status = 'pending'",
    cause,
    now(),
    id,
  );
  if (result.changes === 0) return false;
  notifyReports();
  return true;
}

const emailPendingWhere = `technician_id = ? and status = 'sent' and id not like 'demo-%'
  and email_status is not null and email_status <> 'sent'
  and not (email_status = 'failed' and email_attempts >= ?)`;

export function emailPendingReports(technicianId: string, maxAttempts: number, limit: number) {
  return db
    .getAllSync<ReportRow>(
      `select * from reports where ${emailPendingWhere} order by updated_at limit ?`,
      technicianId,
      maxAttempts,
      limit,
    )
    .map(fromRow);
}

export function emailPendingCount(technicianId: string, maxAttempts: number) {
  return (
    db.getFirstSync<{ count: number }>(
      `select count(*) as count from reports where ${emailPendingWhere}`,
      technicianId,
      maxAttempts,
    )?.count ?? 0
  );
}

export function setEmailStatus(id: string, status: ReportEmailStatus, attempts: number) {
  const result = db.runSync(
    `update reports set email_status = ?, email_attempts = ?
     where id = ? and status = 'sent' and (email_status is not ? or email_attempts <> ?)`,
    status,
    attempts,
    id,
    status,
    attempts,
  );
  if (result.changes > 0) notifyReports('sent');
}

export function subscribeReports(listener: () => void) {
  return stores.sent.subscribe(listener);
}
