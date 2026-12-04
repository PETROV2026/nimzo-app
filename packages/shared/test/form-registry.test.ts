import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { formDefinitionCodes, formDefinitionFor } from '../src/form-registry.ts';

const folder = path.resolve(import.meta.dirname, '../formatos');
const fileCodes = readdirSync(folder)
  .filter((file) => file.endsWith('.json'))
  .map((file) => file.replace('.json', ''));

test('every form file is registered and returns its definition', () => {
  assert.deepEqual([...formDefinitionCodes].sort(), fileCodes.sort());
  for (const code of fileCodes) assert.equal(formDefinitionFor(code)?.code, code);
});

test('an unknown code returns null', () => {
  assert.equal(formDefinitionFor('unknown_form'), null);
  assert.equal(formDefinitionFor('toString'), null);
});
