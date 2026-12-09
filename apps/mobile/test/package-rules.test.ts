import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  formsCount,
  groupByPackage,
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
