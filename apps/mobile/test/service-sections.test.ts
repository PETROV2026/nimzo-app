import assert from 'node:assert/strict';
import { test } from 'node:test';

import { serviceSections } from '../src/service-forms/service-sections.ts';

test('the four Servicios tabs keep their order and names', () => {
  assert.deepEqual(
    serviceSections.map((section) => [section.value, section.label]),
    [
      ['new', 'Nuevo servicio'],
      ['active', 'Activos'],
      ['pending', 'Pendientes'],
      ['history', 'Historial'],
    ],
  );
});

test('every tab explains what it holds in a sentence or two', () => {
  for (const section of serviceSections) {
    assert.ok(section.description.length > 40, section.label);
    assert.ok(section.description.endsWith('.'), section.label);
  }
});
