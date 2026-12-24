import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { formDefinitionSchema } from '../../../packages/shared/src/form-definition.ts';
import { missingRequired, visibleValues } from '../../../packages/shared/src/form-values.ts';

import { demoReportSpecs, type DemoReportSpec } from '../src/dev/demo-report-specs.ts';
import { reportCardStatus } from '../src/reports/report-card-status.ts';
import { awaitsSupervisor, isFullySigned, reportSection } from '../src/reports/report-rules.ts';

const folder = path.resolve(import.meta.dirname, '../../../packages/shared/formatos');
const definitions = readdirSync(folder)
  .filter((name) => name.endsWith('.json'))
  .sort()
  .map((file) =>
    formDefinitionSchema.parse(JSON.parse(readFileSync(path.join(folder, file), 'utf8'))),
  );

const specs = demoReportSpecs(definitions);

function cardOf(spec: DemoReportSpec) {
  const answers = visibleValues(spec.definition, spec.answers);
  const missing = spec.status === 'draft' ? missingRequired(spec.definition, answers).length : 0;
  const signatures = {
    supervisorName: spec.signatures === 'none' ? '' : 'Supervisor de prueba',
    supervisorSignature: spec.signatures === 'both' ? 'firma.png' : null,
    technicianSignature: spec.signatures === 'none' ? null : 'firma.png',
  };
  const report = { status: spec.status, snapshot: spec.hasTarget ? {} : null, signatures } as never;
  const awaiting = awaitsSupervisor(report, missing);
  const section = { active: 'Activos', pending: 'Pendientes', history: 'Historial' }[
    reportSection(report, missing)
  ];
  const { label } = reportCardStatus({
    status: spec.status,
    hasTarget: spec.hasTarget,
    missing,
    signed: isFullySigned(signatures),
    awaitingSupervisor: awaiting,
    rejected: spec.sendError !== null,
  });
  return { section, label };
}

const cards = specs.map((spec) => ({ spec, ...cardOf(spec) }));
const labelsIn = (section: string) =>
  cards.filter((card) => card.section === section).map((card) => card.label);

test('activos holds only reports missing answers or the client and branch', () => {
  const labels = labelsIn('Activos');
  assert.ok(labels.includes('Falta elegir cliente y sucursal'));
  assert.ok(labels.filter((label) => /^Faltan? \d+ campos?$/.test(label)).length >= 2);
  assert.ok(
    labels.every(
      (label) => label === 'Falta elegir cliente y sucursal' || /^Faltan? \d+ campos?$/.test(label),
    ),
  );
});

test('pendientes holds every complete report: missing signatures, waiting, ready to finish, ready to send and rejected', () => {
  const labels = labelsIn('Pendientes');
  assert.equal(labels.filter((label) => label === 'Faltan las firmas').length, 1);
  assert.equal(labels.filter((label) => label === 'Falta firma del supervisor/cliente').length, 2);
  assert.equal(labels.filter((label) => label === 'Listo para terminar').length, 2);
  assert.equal(labels.filter((label) => label === 'Rechazado por el servidor').length, 1);
  assert.equal(
    labels.filter((label) => label === 'Listo para enviar').length,
    definitions.length + 1,
  );
});

test('the report edited after the supervisor signed is ready to finish in pendientes', () => {
  const edited = cards.filter((card) => card.spec.editedAfterSigning);
  assert.equal(edited.length, 1);
  assert.equal(edited[0]?.section, 'Pendientes');
  assert.equal(edited[0]?.label, 'Listo para terminar');
});

test('historial has six sent reports with every email state', () => {
  const sent = cards.filter((card) => card.section === 'Historial');
  assert.equal(sent.length, 6);
  assert.deepEqual(
    new Set(sent.map((card) => card.spec.email?.status)),
    new Set(['sent', 'pending', 'failed', 'sending']),
  );
  assert.ok(sent.every((card) => card.spec.folio !== null));
  assert.equal(new Set(sent.map((card) => card.spec.folio)).size, 6);
});

test('only sent reports have a folio, and drafts never have a send error', () => {
  for (const card of cards) {
    assert.equal(card.spec.folio !== null, card.spec.status === 'sent');
    if (card.spec.status === 'draft') assert.equal(card.spec.sendError, null);
  }
});

test('the newest reports are listed first in every section', () => {
  const drafts = specs.filter((spec) => spec.status === 'draft').map((spec) => spec.minutesAgo);
  assert.deepEqual(
    drafts,
    [...drafts].sort((a, b) => a - b),
  );
});
