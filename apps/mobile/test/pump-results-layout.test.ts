import assert from 'node:assert/strict';
import { test } from 'node:test';

import { pumpResultColumns } from '../src/forms/pump-results-layout.ts';

test('a wide results table shows every column', () => {
  assert.deepEqual(
    pumpResultColumns(900).map((column) => column.key),
    ['label', 'flow', 'adjustedFlow', 'net', 'adjusted', 'minimum', 'result'],
  );
});

test('a narrow results table leaves out the raw readings already shown above it', () => {
  assert.deepEqual(
    pumpResultColumns(700).map((column) => column.key),
    ['label', 'adjustedFlow', 'adjusted', 'minimum', 'result'],
  );
});

test('every column keeps its shared title', () => {
  assert.deepEqual(
    pumpResultColumns(700).map((column) => column.title),
    [
      'Punto de prueba',
      'Flujo ajustado (GPM)',
      'Presión ajustada (PSI)',
      'Mínimo (PSI)',
      'Resultado',
    ],
  );
});
