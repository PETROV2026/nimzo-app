import { randomUUID } from 'expo-crypto';
import type { BranchDetails } from '@/clients/branches-db';
import type { ClientDetails } from '@/clients/clients-db';
import { db } from '@/db/database';
import { demoReportSpecs } from '@/dev/demo-report-specs';
import { demoSignaturePng } from '@/dev/demo-signature';
import {
  formDefinitionCodes,
  formDefinitionFor,
  missingRequired,
  visibleValues,
} from '@nimzo/shared';
import { saveSignaturePng } from '@/forms/signature-files';
import { deletePhoto } from '@/lib/save-photo';
import {
  buildSnapshot,
  photoFiles,
  reportSection,
  type ReportSection,
} from '@/reports/report-rules';
import { deleteSavedPdf } from '@/reports/report-pdf';
import { notifyReports } from '@/reports/reports-db';

const demoClient: ClientDetails = {
  name: 'Cliente de prueba',
  tax_id: null,
  contact_name: 'Contacto de prueba',
  contact_email: 'prueba@example.com',
  contact_phone: null,
  notes: null,
};

const demoBranch: BranchDetails = {
  name: 'Sucursal de prueba',
  address: 'Calle de prueba 123',
  city: 'Ciudad de prueba',
  state: null,
  contact_name: null,
  contact_email: null,
  contact_phone: null,
};

type DemoFiles = {
  answers: string;
  supervisor_signature_uri: string | null;
  technician_signature_uri: string | null;
};

function demoPhotoFiles(answers: string) {
  try {
    return photoFiles(JSON.parse(answers));
  } catch {
    return [];
  }
}

function clearDemoReports(technicianId: string) {
  const rows = db.getAllSync<DemoFiles & { id: string }>(
    "select id, answers, supervisor_signature_uri, technician_signature_uri from reports where technician_id = ? and id like 'demo-%'",
    technicianId,
  );
  for (const row of rows) {
    deleteSavedPdf(row.id);
    if (row.supervisor_signature_uri) deletePhoto(row.supervisor_signature_uri);
    if (row.technician_signature_uri) deletePhoto(row.technician_signature_uri);
    for (const uri of demoPhotoFiles(row.answers)) deletePhoto(uri);
  }
  db.runSync("delete from reports where technician_id = ? and id like 'demo-%'", technicianId);
  return rows.length;
}

export function deleteDemoReports(technicianId: string) {
  const removed = clearDemoReports(technicianId);
  notifyReports();
  return removed;
}

export function createDemoReports(technicianId: string) {
  clearDemoReports(technicianId);
  const target = buildSnapshot(demoClient, demoBranch, null);
  const snapshot = JSON.stringify(target);
  const png = demoSignaturePng();
  const definitions = formDefinitionCodes.flatMap((code) => formDefinitionFor(code) ?? []);
  const specs = demoReportSpecs(definitions);
  for (const spec of specs) {
    const time = new Date(Date.now() - spec.minutesAgo * 60_000).toISOString();
    const signed = spec.signatures === 'both';
    db.runSync(
      `insert into reports (id, technician_id, client_id, branch_id, form_code, form_version, status,
         answers, snapshot, supervisor_name, supervisor_signature_uri, technician_signature_uri,
         started_at, updated_at, signed_at, folio, email_status, email_attempts, send_error,
         signatures_locked, edited_after_signing)
       values (?, ?, 'demo-client', 'demo-branch', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      `demo-${randomUUID()}`,
      technicianId,
      spec.definition.code,
      spec.definition.version,
      spec.status,
      JSON.stringify(visibleValues(spec.definition, spec.answers)),
      spec.hasTarget ? snapshot : '{}',
      spec.signatures === 'none' ? null : 'Supervisor de prueba',
      signed ? saveSignaturePng(png) : null,
      spec.signatures === 'none' ? null : saveSignaturePng(png),
      time,
      time,
      signed ? time : null,
      spec.folio,
      spec.email?.status ?? null,
      spec.email?.attempts ?? 0,
      spec.sendError,
      spec.status === 'draft' ? 0 : 1,
      spec.editedAfterSigning ? 1 : 0,
    );
  }
  notifyReports();
  const sections = specs.map((spec) => {
    const missing =
      spec.status === 'draft'
        ? missingRequired(spec.definition, visibleValues(spec.definition, spec.answers)).length
        : 0;
    return reportSection(
      { status: spec.status, snapshot: spec.hasTarget ? target : null },
      missing,
    );
  });
  const count = (section: ReportSection) => sections.filter((value) => value === section).length;
  return { active: count('active'), pending: count('pending'), sent: count('history') };
}
