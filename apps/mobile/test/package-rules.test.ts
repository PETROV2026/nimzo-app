import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  formsCount,
  groupByPackage,
  packageLines,
  sortByFrequency,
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
    { id: 'f2', title: 'Bomba diésel · Mensual', system: 'Bomba principal' },
    { id: 'f1', title: 'Rociadores · Mensual', system: undefined },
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
    { id: 'f2', title: 'Rociadores · Mensual', system: undefined },
    { id: 'f1', title: null, system: undefined },
  ]);
  assert.ok(lines.every((line) => line.title !== 'retired_form'));
});
