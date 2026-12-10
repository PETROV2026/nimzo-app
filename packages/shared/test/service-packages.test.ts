import assert from 'node:assert/strict';
import { test } from 'node:test';

import { servicePackageName } from '../src/service-packages.ts';

test('a package is named by its frequency and its branch', () => {
  assert.equal(
    servicePackageName({ frequency: 'semiannual', branch: { name: 'Bodega Poniente' } }),
    'Semestral, Bodega Poniente',
  );
});

test('without a branch name the frequency is enough', () => {
  assert.equal(servicePackageName({ frequency: 'weekly', branch: null }), 'Semanal');
  assert.equal(servicePackageName({ frequency: 'annual', branch: { name: '  ' } }), 'Anual');
});
