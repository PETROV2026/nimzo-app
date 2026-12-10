import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  createdLabel,
  draftsLabel,
  formsCount,
  groupByPackage,
  packageDrafts,
  packageLines,
  packageSummary,
  sortByFrequency,
  visitMessage,
  visitNote,
  visitPlan,
} from '../src/service-packages/package-rules.ts';

const order = ['weekly', 'monthly', 'quarterly', 'semiannual', 'annual'] as const;

test('packages are sorted from weekly to annual', () => {
  const packages = [
    { id: 'annual', frequency: 'annual' },
    { id: 'weekly', frequency: 'weekly' },
    { id: 'quarterly', frequency: 'quarterly' },
    { id: 'monthly', frequency: 'monthly' },
  ] as const;

  assert.deepEqual(
    sortByFrequency(packages, order).map((item) => item.id),
    ['weekly', 'monthly', 'quarterly', 'annual'],
  );
});

test('forms are grouped by their package', () => {
  const groups = groupByPackage([
    { id: 'form-1', packageId: 'monthly' },
    { id: 'form-2', packageId: 'annual' },
    { id: 'form-3', packageId: 'monthly' },
  ]);

  assert.deepEqual(
    groups.get('monthly')?.map((form) => form.id),
    ['form-1', 'form-3'],
  );
  assert.deepEqual(
    groups.get('annual')?.map((form) => form.id),
    ['form-2'],
  );
  assert.equal(groups.get('weekly'), undefined);
});

test('the number of forms uses singular for one form', () => {
  assert.equal(formsCount(1), '1 formato');
  assert.equal(formsCount(4), '4 formatos');
});

test('package forms show their title and system, sorted by title', () => {
  const lines = packageLines(
    [
      { id: 'f1', formCode: 'sprinklers_monthly', systemId: null },
      { id: 'f2', formCode: 'diesel_pump_monthly', systemId: 's1' },
    ],
    new Map([
      ['sprinklers_monthly', 'Rociadores · Mensual'],
      ['diesel_pump_monthly', 'Bomba diésel · Mensual'],
    ]),
    [{ id: 's1', name: 'Bomba principal' }],
  );
  assert.deepEqual(lines, [
    {
      id: 'f2',
      formCode: 'diesel_pump_monthly',
      title: 'Bomba diésel · Mensual',
      system: 'Bomba principal',
    },
    { id: 'f1', formCode: 'sprinklers_monthly', title: 'Rociadores · Mensual', system: undefined },
  ]);
});

test('a form missing from the catalog never shows its internal code and goes last', () => {
  const lines = packageLines(
    [
      { id: 'f1', formCode: 'retired_form', systemId: null },
      { id: 'f2', formCode: 'sprinklers_monthly', systemId: null },
    ],
    new Map([['sprinklers_monthly', 'Rociadores · Mensual']]),
    [],
  );
  assert.deepEqual(lines, [
    { id: 'f2', formCode: 'sprinklers_monthly', title: 'Rociadores · Mensual', system: undefined },
    { id: 'f1', formCode: 'retired_form', title: null, system: undefined },
  ]);
  assert.ok(lines.every((line) => line.title !== 'retired_form'));
});

const catalog = new Map([
  ['diesel_pump_monthly', { title: 'Bomba diésel · Mensual', version: 2 }],
  ['sprinklers_monthly', { title: 'Rociadores · Mensual', version: 1 }],
  ['observations_report', { title: 'Reporte de observaciones', version: 1 }],
]);

const pump = { id: 's1', name: 'Bomba principal', isActive: true };
const network = { id: 's2', name: 'Red de rociadores', isActive: true };

test('a visit creates one report per form, each with its system and version', () => {
  const plan = visitPlan(
    [
      { formCode: 'sprinklers_monthly', systemId: 's2' },
      { formCode: 'diesel_pump_monthly', systemId: 's1' },
      { formCode: 'observations_report', systemId: null },
    ],
    catalog,
    [pump, network],
  );

  assert.deepEqual(plan.create, [
    { title: 'Bomba diésel · Mensual', version: 2, formCode: 'diesel_pump_monthly', system: pump },
    {
      title: 'Reporte de observaciones',
      version: 1,
      formCode: 'observations_report',
      system: null,
    },
    { title: 'Rociadores · Mensual', version: 1, formCode: 'sprinklers_monthly', system: network },
  ]);
  assert.deepEqual(plan.skipped, []);
});

test('a visit skips deactivated forms and inactive or missing systems', () => {
  const plan = visitPlan(
    [
      { formCode: 'retired_form', systemId: 's1' },
      { formCode: 'sprinklers_monthly', systemId: 's2' },
      { formCode: 'diesel_pump_monthly', systemId: 'gone' },
      { formCode: 'observations_report', systemId: null },
    ],
    catalog,
    [pump, { ...network, isActive: false }],
  );

  assert.deepEqual(
    plan.create.map((report) => report.formCode),
    ['observations_report'],
  );
  assert.deepEqual(plan.skipped, [
    { title: null, system: 'Bomba principal' },
    { title: 'Rociadores · Mensual', system: 'Red de rociadores' },
    { title: 'Bomba diésel · Mensual', system: undefined },
  ]);
});

test('only drafts of the same package are counted', () => {
  const drafts = [
    { servicePackageId: 'monthly' },
    { servicePackageId: 'annual' },
    { servicePackageId: 'monthly' },
    { servicePackageId: null },
  ];
  assert.equal(packageDrafts(drafts, 'monthly'), 2);
  assert.equal(packageDrafts(drafts, 'weekly'), 0);
});

test('the visit dialog lists the services to create', () => {
  const plan = visitPlan(
    [
      { formCode: 'diesel_pump_monthly', systemId: 's1' },
      { formCode: 'observations_report', systemId: null },
    ],
    catalog,
    [pump],
  );
  assert.equal(
    visitMessage('Sucursal Centro', plan.create),
    'Se crearán 2 servicios para Sucursal Centro: Bomba diésel · Mensual (Bomba principal), Reporte de observaciones.',
  );
  assert.equal(
    visitMessage('Sucursal Centro', []),
    'Ningún formato de este paquete está disponible en este dispositivo.',
  );
});

test('the visit note warns about existing drafts and skipped forms', () => {
  assert.equal(visitNote(0, []), undefined);
  assert.equal(visitNote(2, []), 'Ya tienes 2 servicios de este paquete en Activos.');
  assert.equal(
    visitNote(0, [{ title: null, system: 'Bomba principal' }]),
    'No se creará: Formato desactivado (Bomba principal). Su formato o su sistema ya no está disponible.',
  );
});

test('the created message uses singular for one service', () => {
  assert.equal(createdLabel(1), '1 servicio creado');
  assert.equal(createdLabel(4), '4 servicios creados');
});

test('the package summary says how many forms and systems it covers', () => {
  assert.equal(packageSummary([]), 'Sin formatos');
  assert.equal(packageSummary([{ systemId: null }]), '1 formato');
  assert.equal(
    packageSummary([{ systemId: 's1' }, { systemId: 's1' }, { systemId: null }]),
    '3 formatos para 1 sistema',
  );
  assert.equal(
    packageSummary([
      { systemId: 's1' },
      { systemId: 's2' },
      { systemId: null },
      { systemId: 's2' },
    ]),
    '4 formatos para 2 sistemas',
  );
});

test('a visit in progress shows how many services wait in Activos', () => {
  assert.equal(draftsLabel(0), null);
  assert.equal(draftsLabel(1), '1 servicio en Activos');
  assert.equal(draftsLabel(3), '3 servicios en Activos');
});
