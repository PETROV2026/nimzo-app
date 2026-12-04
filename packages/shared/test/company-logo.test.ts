import assert from 'node:assert/strict';
import { test } from 'node:test';

import { companyLogoProblem } from '../src/company-logo.ts';

const good = { type: 'image/png', bytes: 100_000, width: 600, height: 200 };

test('a png or webp logo that is light and big enough has no problem', () => {
  assert.equal(companyLogoProblem(good), null);
  assert.equal(companyLogoProblem({ ...good, type: 'image/webp' }), null);
});

test('other image types are rejected', () => {
  assert.equal(companyLogoProblem({ ...good, type: 'image/jpeg' }), 'Usa un archivo PNG o WebP.');
});

test('logos over 512 KB are rejected', () => {
  assert.match(companyLogoProblem({ ...good, bytes: 524_289 }) ?? '', /512 KB/);
});

test('logos under 300 px on their longest side are rejected', () => {
  assert.match(companyLogoProblem({ ...good, width: 299, height: 120 }) ?? '', /300 px/);
  assert.equal(companyLogoProblem({ ...good, width: 120, height: 300 }), null);
});
