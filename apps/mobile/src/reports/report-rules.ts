import type { ReportStatus, TablesInsert } from '@nimzo/shared';
import type { BranchDetails } from '@/clients/branches-db';
import type { ClientDetails } from '@/clients/clients-db';
import type { SystemDetails } from '@/clients/systems-db';
import type { SignaturesValue } from '@/forms/signatures-block';
import { type FormValues, sameAnswers } from '../../../../packages/shared/src/form-values.ts';
import type { LocalReport } from '@/reports/reports-db';
import { isRejection, isServerError } from '../lib/sync-errors.ts';

export type LocalReportStatus = Exclude<ReportStatus, 'sent'>;

const clientKeys = ['name', 'tax_id', 'contact_name', 'contact_email', 'contact_phone'] as const;
const branchKeys = [
  'name',
  'address',
  'city',
  'state',
  'contact_name',
  'contact_email',
  'contact_phone',
] as const;
const systemKeys = ['system_type', 'name', 'location'] as const;

export type ReportSnapshot = {
  client: Pick<ClientDetails, (typeof clientKeys)[number]>;
  branch: Pick<BranchDetails, (typeof branchKeys)[number]>;
  system: Pick<SystemDetails, (typeof systemKeys)[number]> | null;
};

function pick<T, K extends keyof T>(source: T, keys: readonly K[]): Pick<T, K> {
  return Object.fromEntries(keys.map((key) => [key, source[key]])) as Pick<T, K>;
}

export function buildSnapshot(
  client: ClientDetails,
  branch: BranchDetails,
  system: SystemDetails | null,
): ReportSnapshot {
  return {
    client: pick(client, clientKeys),
    branch: pick(branch, branchKeys),
    system: system ? pick(system, systemKeys) : null,
  };
}

const allowedChange: Record<LocalReportStatus, LocalReportStatus> = {
  draft: 'pending',
  pending: 'draft',
};

export function canChangeStatus(from: LocalReportStatus, to: LocalReportStatus) {
  return allowedChange[from] === to;
}

export function canDeleteReport(status: ReportStatus) {
  return status === 'draft';
}

export function parseAnswers(value: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(value);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export function isFullySigned(signatures: SignaturesValue) {
  return Boolean(
    signatures.supervisorName.trim() &&
    signatures.supervisorSignature &&
    signatures.technicianSignature,
  );
}

export function isSealed(signatures: SignaturesValue) {
  return signatures.supervisorSignature !== null;
}

export function awaitsSupervisor(
  report: Pick<LocalReport, 'status' | 'snapshot' | 'signatures'>,
  missing: number | null,
) {
  const { supervisorSignature, technicianSignature } = report.signatures;
  return (
    report.status === 'draft' &&
    report.snapshot !== null &&
    missing === 0 &&
    technicianSignature !== null &&
    supervisorSignature === null
  );
}

export type ReportSection = 'active' | 'pending' | 'history';

export function reportSection(
  report: Pick<LocalReport, 'status' | 'snapshot'>,
  missing: number | null,
): ReportSection {
  if (report.status === 'sent') return 'history';
  if (report.status === 'pending') return 'pending';
  return report.snapshot !== null && missing === 0 ? 'pending' : 'active';
}

export function canFinish(report: { status: ReportStatus; signedAt: string | null }) {
  return report.status === 'draft' && report.signedAt !== null;
}

export function parseSnapshot(value: string): ReportSnapshot | null {
  try {
    const parsed: unknown = JSON.parse(value);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
    const snapshot = parsed as Partial<ReportSnapshot>;
    return snapshot.client && snapshot.branch ? (snapshot as ReportSnapshot) : null;
  } catch {
    return null;
  }
}

export function selectionProblem(
  client: { id: string },
  branch: { id: string; clientId: string },
  system: { branchId: string } | null,
) {
  if (branch.clientId !== client.id) return 'La sucursal no pertenece al cliente.';
  if (system && system.branchId !== branch.id) return 'El sistema no pertenece a la sucursal.';
  return undefined;
}

export function unusedSignatureFiles(before: SignaturesValue, after: SignaturesValue | null) {
  const kept = new Set([after?.supervisorSignature, after?.technicianSignature]);
  return [before.supervisorSignature, before.technicianSignature].filter(
    (uri): uri is string => Boolean(uri) && !kept.has(uri),
  );
}

export function photoFiles(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(photoFiles);
  if (typeof value !== 'object' || value === null) return [];
  const { uri } = value as { uri?: unknown };
  if (typeof uri === 'string') return uri.startsWith('file://') ? [uri] : [];
  return Object.values(value).flatMap(photoFiles);
}

function fileName(uri: string) {
  return uri.slice(uri.lastIndexOf('/') + 1);
}

export function unusedPhotoFiles(files: readonly string[], answers: readonly unknown[]) {
  const used = new Set(answers.flatMap(photoFiles).map(fileName));
  return files.filter((uri) => !used.has(fileName(uri)));
}

export type ReportTarget = { clientId: string; branchId: string; systemId: string | null };

export function resolveTarget<
  C extends { id: string },
  B extends { id: string; clientId: string },
  S extends { id: string; branchId: string },
>(target: ReportTarget, clients: readonly C[], branches: readonly B[], systems: readonly S[]) {
  const client = clients.find((item) => item.id === target.clientId);
  const branch = branches.find((item) => item.id === target.branchId);
  const system = target.systemId ? systems.find((item) => item.id === target.systemId) : null;
  if (!client || !branch || system === undefined) return null;
  return { client, branch, system };
}

export function needsSave(saved: FormValues | null, next: FormValues) {
  return saved === null || !sameAnswers(saved, next);
}

export type ReportInsert = Omit<TablesInsert<'reports'>, 'company_id'>;

type ReportToSend = Pick<
  LocalReport,
  | 'id'
  | 'technicianId'
  | 'clientId'
  | 'branchId'
  | 'systemId'
  | 'servicePackageId'
  | 'formCode'
  | 'formVersion'
  | 'answers'
  | 'snapshot'
  | 'signatures'
  | 'startedAt'
  | 'signedAt'
>;

type UploadedFiles = {
  serviceFormId: number;
  supervisorSignaturePath: string;
  technicianSignaturePath: string;
};

export function reportFolder({ technicianId, id }: { technicianId: string; id: string }) {
  return `${technicianId}/${id}`;
}

export function withBucketPaths(value: unknown, folder: string): unknown {
  if (Array.isArray(value)) return value.map((item) => withBucketPaths(item, folder));
  if (typeof value !== 'object' || value === null) return value;
  const { uri, ...rest } = value as { uri?: unknown };
  if (typeof uri === 'string') {
    return uri.startsWith('file://') ? { ...rest, path: `${folder}/${fileName(uri)}` } : value;
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, withBucketPaths(item, folder)]),
  );
}

export function reportInsert(report: ReportToSend, files: UploadedFiles): ReportInsert | null {
  if (!report.snapshot || !report.signedAt) return null;
  return {
    id: report.id,
    technician_id: report.technicianId,
    client_id: report.clientId,
    branch_id: report.branchId,
    system_id: report.systemId,
    service_package_id: report.servicePackageId,
    service_form_id: files.serviceFormId,
    form_code: report.formCode,
    form_version: report.formVersion,
    answers: withBucketPaths(report.answers, reportFolder(report)) as ReportInsert['answers'],
    snapshot: report.snapshot as ReportInsert['snapshot'],
    supervisor_name: report.signatures.supervisorName.trim(),
    supervisor_signature_path: files.supervisorSignaturePath,
    technician_signature_path: files.technicianSignaturePath,
    started_at: report.startedAt,
    signed_at: report.signedAt,
  };
}

export function sendOutcome(error: unknown): 'sent' | 'rejected' | 'retry' {
  if (!isServerError(error)) return 'retry';
  if (error.code === '23505') return 'sent';
  return isRejection(error) ? 'rejected' : 'retry';
}
